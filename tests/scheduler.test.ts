import { expect, it } from "vitest";
import fc from "fast-check";
import {
  DAY,
  facts,
  profile,
  profiles,
  selectQuestion,
  seeded,
  displayScore,
  parseAnswer,
  multiplication,
  automaticity,
  type Attempt,
} from "../src/domain/learning";
import { attempt } from "./fixtures";
const now = Date.UTC(2024, 1, 29),
  base = Array.from({ length: 22 }, (_, i) => ({
    ...attempt(i),
    questionId: facts[i].id,
  })),
  empty = profile([]);
it("keeps the configured category mix and redistributes absent categories", () => {
  const ps = profiles([]);
  facts.forEach((q, i) =>
    ps.set(q.id, { ...empty, score: [1, 6, null, 10][i % 4] }),
  );
  const rng = seeded(710),
    counts = new Map<string, number>(),
    seen = new Set<string>();
  for (let i = 0; i < 20000; i++) {
    const { category, q } = selectQuestion(base, now, rng, null, ps);
    counts.set(category, 1 + (counts.get(category) ?? 0));
    seen.add(q.id);
  }
  for (const [category, p] of [
    ["weak", 0.5],
    ["developing", 0.25],
    ["untested", 0.15],
    ["strong", 0.1],
  ] as const) {
    expect(Math.abs(counts.get(category)! / 20000 - p)).toBeLessThan(
      5 * Math.sqrt((p * (1 - p)) / 20000),
    );
  }
  expect(seen.size).toBe(141);
  for (const [score, category] of [
    [1, "weak"],
    [6, "developing"],
    [null, "untested"],
    [10, "strong"],
  ] as const) {
    for (const q of facts) ps.set(q.id, { ...empty, score });
    expect(selectQuestion(base, now, rng, null, ps).category).toBe(category);
  }
});
it("favours due over future reviews and uses directed targets", () => {
  const ps = profiles([]);
  for (const [i, q] of facts.entries())
    ps.set(q.id, {
      ...empty,
      score: 7,
      due: now + (i % 2 ? 1 : -10) * DAY,
      last: now - DAY,
      interval: 1,
    });
  const rng = seeded(209);
  let overdue = 0;
  for (let i = 0; i < 4000; i++) {
    const q = selectQuestion(base, now, rng, null, ps).q;
    if (ps.get(q.id)!.due! < now) overdue++;
  }
  expect(overdue).toBeGreaterThan(2600);
  expect(selectQuestion([], now, () => 0, "8x7", ps).q.id).toBe("8x7");
  expect(selectQuestion([], now, () => 0, "12", ps).q.a).toBe(12);
});
it("resurfaces mistakes after intervening questions across sessions", () => {
  const a = attempt(1, false),
    rows = [a, ...base.slice(0, 3).map((r) => ({ ...r, sessionId: "second" }))];
  expect(selectQuestion(rows, now, seeded(1))).toEqual({
    q: facts.find((f) => f.id === a.questionId),
    category: "retry",
  });
  const again = selectQuestion(
    [...rows, { ...a, correct: true }],
    now,
    seeded(1),
  );
  expect(again.q.id).not.toBe(a.questionId);
});
it("advances on fast scheduled success, regresses on lapse, holds slow retrieval", () => {
  const days = [0, 1, 4, 11];
  const a = days.map((d, i) => attempt(i, true, 1000, d));
  expect(profile(a).interval).toBe(14);
  expect(profile([...a, attempt(6, false, 50, 25)]).interval).toBe(7);
  expect(profile([...a, attempt(6, true, 8500, 40)]).interval).toBe(14);
  expect(profile([...a, attempt(6, true, null, 40)]).interval).toBe(14);
  expect(profile([...a, attempt(6, true, 1000, 11)]).longestGap).toBe(7);
  expect(
    profile([attempt(1, true, 1500), attempt(2, true, 2000, 450)]).longestGap,
  ).toBe(449);
});
it("uses UTC elapsed intervals across leap days, DST and clock adjustments", () => {
  for (const start of [
    "2024-02-28T12:00:00Z",
    "2024-03-10T00:30:00-05:00",
    "2024-11-03T01:00:00-04:00",
  ]) {
    const at = Date.parse(start),
      a = { ...attempt(0), at },
      b = { ...attempt(1), at: at + DAY };
    expect(profile([b, a]).longestGap).toBe(1);
    expect(profile([a]).due).toBe(at + DAY);
  }
});
it("handles reversal ties, bad timing, recent recovery and slow answers", () => {
  const a = Array.from({ length: 20 }, (_, i) => attempt(i, i >= 10));
  expect(profile(a).accuracy).toBe(0.5);
  expect(profile(a).recentAccuracy).toBe(1);
  expect(profile(a).streak).toBe(10);
  expect(profile([attempt(0, false, 10)]).speed).toBeNull();
  for (const ms of [NaN, Infinity, -1, null])
    expect(profile([attempt(1, true, ms)]).speed).toBeNull();
  expect(profile([attempt(0, true, 3000)], 1.5).speed).toBe(1);
  expect(automaticity(20000)).toBe(0);
  expect(displayScore(9.9999)).toBe("9.9");
  expect(profile([attempt(0), attempt(1, false, 2000, 0)])).toEqual(
    profile([attempt(1, false, 2000, 0), attempt(0)]),
  );
});
it("produces mathematically sound grades and terminates for arbitrary histories", () =>
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 0, max: 143 }), { maxLength: 40 }),
      fc.integer(),
      (indices, seed) => {
        const rows: Attempt[] = indices.map((n, i) => {
          const q = facts[n],
            submitted = i % 2 === 0 ? q.answer : q.answer + 1;
          expect(multiplication.grade(q, parseAnswer(String(submitted))!)).toBe(
            submitted === q.a * q.b,
          );
          return {
            ...attempt(i),
            a: q.a,
            b: q.b,
            questionId: q.id,
            expected: q.answer,
            submitted,
            correct: q.answer === submitted,
          };
        });
        const q = selectQuestion(rows, now, seeded(seed)).q;
        expect(facts).toContain(q);
        expect(q.id).not.toBe(rows.at(-1)?.questionId);
      },
    ),
    { seed: 22, numRuns: 500 },
  ));

it("cannot promote a fact by failing its third assessment, or master from a single timed recall", () => {
  const rows = [attempt(0), attempt(1)];
  expect(profile([...rows, attempt(2, false)]).score).toBeLessThan(
    profile(rows).score!,
  );
  const days = [0, 1, 4, 11, 25, 55, 115, 175, 235, 295];
  expect(
    profile(days.map((d, i) => attempt(i, true, i === 9 ? 1000 : null, d)))
      .score,
  ).toBeLessThan(10);
});
