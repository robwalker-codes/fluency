import { DAY, type Attempt } from "../src/domain/learning";
export const attempt = (
  i: number,
  correct = true,
  ms: number | null = 1500,
  day = i,
): Attempt => ({
  id: "a" + i,
  sessionId: "s",
  module: "multiplication",
  questionId: "7x8",
  a: 7,
  b: 8,
  expected: 56,
  submitted: correct ? 56 : 55,
  correct,
  ms,
  at: Date.UTC(2025, 0, 1) + day * DAY,
  category: "baseline",
  scoring: 1,
  scheduler: 1,
});
