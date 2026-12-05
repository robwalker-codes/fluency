import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  facts,
  fact,
  parseAnswer,
  automaticity,
  median,
  profile,
  classify,
  scoreConfig,
  selectQuestion,
  seeded,
  type Attempt,
} from "../src/domain/learning";
import { attempt } from "./fixtures";
describe("ordered multiplication", () => {
  it("generates every valid pair and keeps separate orientations", () => {
    expect(facts).toHaveLength(144);
    expect(new Set(facts.map((f) => f.id)).size).toBe(144);
    for (const f of facts) {
      expect(f.answer).toBe(f.a * f.b);
      expect(f.relationship).toBe(fact(f.b, f.a).relationship);
    }
    expect(fact(7, 8).id).not.toBe(fact(8, 7).id);
  });
  it.each([0, -1, 1.5, 13, NaN, Infinity])("rejects operand %s", (n) => {
    expect(() => fact(n, 1)).toThrow();
    expect(() => fact(1, n)).toThrow();
  });
  it.each([
    "",
    " 7",
    "7 ",
    "-1",
    "1.0",
    "1e1",
    "1 2",
    "NaN",
    "Infinity",
    "1".repeat(20),
  ])("rejects %j", (s) => expect(parseAnswer(s)).toBeNull());
  it("accepts leading zeroes", () => expect(parseAnswer("007")).toBe(7));
});
describe("scoring evidence", () => {
  it("distinguishes no history from failure", () => {
    expect(profile([]).score).toBeNull();
    expect(profile([attempt(0, false)]).score).toBe(0);
    expect(profile([attempt(0)]).score).toBe(5);
  });
  it("measures median and interpolates timing", () => {
    expect(median([])).toBeNull();
    expect(median([6, 1, 4])).toBe(4);
    expect(median([1, 5])).toBe(3);
    for (const [ms, v] of scoreConfig.speed) {
      expect(automaticity(ms)).toBeCloseTo(v);
      expect(automaticity(ms - 1)).toBeGreaterThanOrEqual(v);
      expect(automaticity(ms + 1)).toBeLessThanOrEqual(v);
    }
    expect(automaticity(3500)).toBeCloseTo(0.7);
  });
  it("requires spaced successful recalls for mastery", () => {
    const days = [0, 1, 4, 11, 25, 55, 115, 175, 235, 295];
    const rows = days.map((d, i) => attempt(i, true, 1000, d));
    expect(profile(rows).score).toBe(10);
    expect(
      profile(rows.map((r) => ({ ...r, at: rows[0].at }))).score,
    ).toBeLessThanOrEqual(8);
    expect(profile([...rows, attempt(20, false, 1, 296)]).score).toBeLessThan(
      10,
    );
    expect(profile(rows.map((r) => ({ ...r, ms: null }))).speed).toBeNull();
  });
  it("classifies displayed boundaries", () =>
    expect([null, 0, 3, 5, 7, 9, 10].map(classify)).toEqual([
      "Not assessed",
      "Weak",
      "Emerging",
      "Developing",
      "Strong",
      "Highly proficient",
      "Mastered",
    ]));
  it("bounds all profiles, deterministically", () =>
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            correct: fc.boolean(),
            ms: fc.integer({ min: 0, max: 100000 }),
          }),
          { minLength: 1, maxLength: 80 },
        ),
        (xs) => {
          const a = xs.map((x, i) => attempt(i, x.correct, x.ms));
          const p = profile(a);
          expect(p.score).toBeGreaterThanOrEqual(0);
          expect(p.score).toBeLessThanOrEqual(10);
          expect(profile([...a].reverse())).toEqual(p);
          if (p.longestGap < 30) expect(p.score).toBeLessThan(10);
        },
      ),
      { seed: 117 },
    ));
});
it("selects a reproducible untested sequence without adjacent repeats", () => {
  const simulate = () => {
    const rng = seeded(42);
    const history: Attempt[] = [];
    for (let i = 0; i < 144; i++) {
      const { q } = selectQuestion(history, Date.UTC(2025, 1, 1), rng);
      expect(q.id).not.toBe(history.at(-1)?.questionId);
      history.push({
        ...attempt(i),
        at: i,
        questionId: q.id,
        a: q.a,
        b: q.b,
        expected: q.answer,
        submitted: q.answer,
      });
    }
    return history.map((a) => a.questionId);
  };
  expect(simulate()).toEqual(simulate());
});
