import { performance } from "node:perf_hooks";
import { cpus, totalmem, release, arch } from "node:os";
import {
  facts,
  profiles,
  selectQuestion,
  seeded,
  DAY,
  type Attempt,
} from "../src/domain/learning";
import { encode, decode, combine } from "../src/data/backup";
import { defaults, newSession } from "../src/services/model";
console.log(
  process.version,
  process.platform,
  release(),
  arch(),
  cpus()[0].model,
  Math.round(totalmem() / 2 ** 30) + " GiB",
);
for (const n of [10000, 100000]) {
  const rng = seeded(2026),
    start = Date.UTC(2024, 0, 1),
    s = {
      ...newSession([], [], defaults, null),
      id: "bench",
      start,
      limit: 0,
      count: n,
    };
  const rows: Attempt[] = Array.from({ length: n }, (_, i) => {
    const q = facts[Math.floor(rng() * 144)],
      correct = rng() > 0.2;
    return {
      id: "a" + i,
      at: start + i * 60000,
      category: "baseline",
      module: "multiplication",
      sessionId: s.id,
      questionId: q.id,
      a: q.a,
      b: q.b,
      expected: q.answer,
      submitted: correct ? q.answer : 0,
      correct,
      ms: Math.floor(500 + rng() * 8500),
      scheduler: 1,
      scoring: 1,
    };
  });
  const data = { attempts: rows, sessions: [s], prefs: defaults, revision: 0 };
  const measure = <T>(name: string, fn: () => T) => {
    const t = performance.now(),
      result = fn();
    console.log(n, name, (performance.now() - t).toFixed(1) + " ms");
    return result;
  };
  const stats = measure("rebuild all profiles", () => profiles(rows));
  measure("100 selections with cached profiles", () => {
    for (let i = 0; i < 100; i++)
      selectQuestion(rows, start + n * DAY, rng, null, stats);
  });
  const raw = measure("serialize backup", () => encode(data, Date.now()));
  const b = measure("validate backup", () => decode(raw));
  measure("merge matching backup", () => combine(data, b));
  console.log("JSON bytes", Buffer.byteLength(raw));
}
