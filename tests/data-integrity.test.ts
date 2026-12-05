import "fake-indexeddb/auto";
import { it, expect, vi } from "vitest";
import fc from "fast-check";
import { attempt } from "./fixtures";
import { Store } from "../src/data/store";
import { newSession, defaults, type Snapshot } from "../src/services/model";
import { decode, encode, combine, maxBytes } from "../src/data/backup";
function fixture(n = 1): Snapshot {
  const s = newSession([], [], defaults, null);
  return {
    prefs: defaults,
    sessions: [{ ...s, start: Date.UTC(2024, 0, 1), count: n, limit: 0 }],
    revision: 0,
    attempts: Array.from({ length: n }, (_, i) => ({
      ...attempt(i, true, 600, i % 11),
      sessionId: s.id,
    })),
  };
}
it("round-trips empty, large and generated histories and merges idempotently", () => {
  const empty = { ...fixture(0), sessions: [] };
  expect(decode(encode(empty, 0)).sessions).toEqual([]);
  for (const n of [10000, 0])
    expect(decode(encode(fixture(n), 0)).attempts).toHaveLength(n);
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 80 }), (n) => {
      const d = fixture(n),
        b = decode(encode(d, 0)),
        merged = combine(d, b);
      expect(combine({ ...merged, revision: 1 }, b)).toEqual(merged);
      expect(b.prefs).toEqual(d.prefs);
      expect(b.attempts).toEqual(d.attempts);
    }),
    { seed: 108 },
  );
});
it("rejects malformed, oversized, conflicting and disconnected backups", () => {
  const d = fixture(),
    b = decode(encode(d, 0)),
    a = b.attempts[0],
    s = b.sessions[0];
  for (const invalid of [
    { ...b, format: 2 },
    { ...b, version: "<img>" },
    { ...b, extra: "x" },
    { ...b, exportedAt: "yesterday" },
    { ...b, attempts: [{ ...a, submitted: 0 }] },
    { ...b, attempts: [{ ...a, id: "<script>" }] },
    { ...b, attempts: [{ ...a, at: -1 }] },
    { ...b, attempts: [{ ...a, ms: 1e10 }] },
    { ...b, attempts: [{ ...a, expected: 0 }] },
    { ...b, sessions: [s, s] },
    { ...b, sessions: [{ ...s, count: 2 }] },
    { ...b, sessions: [{ ...s, token: a.id }] },
    { ...b, sessions: [s, { ...s, id: "more", count: 0 }] },
    { ...b, sessions: [{ ...s, end: 0 }] },
  ])
    expect(() => decode(JSON.stringify(invalid))).toThrow();
  expect(() => decode("incomplete")).toThrow(/JSON/);
  const other = fixture(0);
  expect(() => combine(d, decode(encode(other, 0)))).toThrow(/open sessions/);
  expect(() => combine(d, { ...b, sessions: [{ ...s, count: 4 }] })).toThrow(
    /conflict/,
  );
  const size = vi
    .spyOn(Blob.prototype, "size", "get")
    .mockReturnValue(maxBytes + 1);
  try {
    expect(() => decode("{}")).toThrow(/MiB/);
  } finally {
    size.mockRestore();
  }
});
it("rolls back clearing and all staged writes on quota failure", async () => {
  const store = new Store(crypto.randomUUID()),
    d = fixture();
  await store.commit(0, d);
  const original = await store.read();
  const spy = vi
    .spyOn(IDBObjectStore.prototype, "add")
    .mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
  try {
    await expect(store.commit(1, { clear: true, ...d })).rejects.toThrow(
      "Storage full",
    );
  } finally {
    spy.mockRestore();
  }
  expect(await store.read()).toEqual(original);
  await store.commit(1, { clear: true, prefs: { ...defaults, theme: "dark" } });
  expect((await store.read()).attempts).toEqual([]);
});
it("serializes racing clients against a shared revision", async () => {
  const name = crypto.randomUUID(),
    x = new Store(name),
    y = new Store(name);
  const r = await Promise.allSettled([
    x.commit(0, { prefs: defaults }),
    y.commit(0, { prefs: defaults }),
  ]);
  expect(r.filter((a) => a.status === "fulfilled")).toHaveLength(1);
  expect((await y.read()).revision).toBe(1);
});

it("checks session interval bounds, full active sessions and cross-backup token collisions", () => {
  const d = fixture(10),
    last = d.attempts.at(-1)!,
    s = d.sessions[0],
    b = decode(encode(d, 0));
  const end = Math.max(...d.attempts.map((a) => a.at));
  const closed = { ...b.sessions[0], end, status: "finished" as const };
  expect(
    decode(JSON.stringify({ ...b, sessions: [closed] })).sessions[0].end,
  ).toBe(end);
  for (const bad of [
    { ...s, start: last.at + 1 },
    { ...closed, end: end - 1 },
    { ...s, limit: 10 },
    { ...closed, end: s.start - 1 },
  ])
    expect(() => decode(JSON.stringify({ ...b, sessions: [bad] }))).toThrow();
  const active = { ...newSession([], [], defaults, null), token: last.id };
  expect(() =>
    combine(
      { ...d, attempts: [], sessions: [active] },
      { ...b, sessions: [closed] },
    ),
  ).toThrow(/session state/);
  const local = { ...d, attempts: [], sessions: [] };
  expect(combine(local, { ...b, sessions: [closed] }).sessions).toEqual([
    closed,
  ]);
});
