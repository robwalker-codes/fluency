import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import { Store } from "../src/data/store";
import { encode, decode, combine } from "../src/data/backup";
import { defaults, newSession } from "../src/services/model";
import { attempt } from "./fixtures";
it("commits a response and session together, rejects stale tab and duplicate writes", async () => {
  const db = new Store("test-" + crypto.randomUUID());
  const s = newSession([], [], defaults, null, () => 0);
  await db.commit(0, { sessions: [s] });
  const a = { ...attempt(1), sessionId: s.id };
  await db.commit(1, { attempts: [a], sessions: [{ ...s, count: 1 }] });
  await expect(db.commit(1, { clear: true })).rejects.toThrow();
  await expect(
    db.commit(2, { attempts: [a], sessions: [{ ...s, count: 3 }] }),
  ).rejects.toThrow();
  const restored = await db.read();
  expect(restored.sessions[0].count).toBe(1);
  expect(restored.attempts).toEqual([a]);
  expect(restored.revision).toBe(2);
});
it("validates and merges canonical records before replacing data", () => {
  const s = {
    ...newSession([], [], defaults, null),
    start: Date.UTC(2024, 0, 1),
    count: 1,
  };
  const a = { ...attempt(1), sessionId: s.id };
  const data = { attempts: [a], sessions: [s], prefs: defaults, revision: 0 };
  const parsed = decode(encode(data, Date.now()));
  expect(parsed.attempts).toEqual([a]);
  expect(combine(data, parsed).attempts).toEqual([a]);
  expect(() =>
    combine(data, { ...parsed, attempts: [{ ...a, ms: 2800 }] }),
  ).toThrow(/conflict/i);
  for (const value of [
    null,
    {},
    { ...parsed, attempts: [a, a] },
    { ...parsed, app: "other" },
    { ...parsed, sessions: [] },
    { ...parsed, attempts: [{ ...a, a: 0 }] },
    { ...parsed, attempts: [{ ...a, ms: -1 }] },
    { ...parsed, attempts: [{ ...a, correct: false }] },
  ])
    expect(() => decode(JSON.stringify(value))).toThrow();
});
