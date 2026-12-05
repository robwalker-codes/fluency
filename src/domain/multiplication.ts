export type Category =
  | "baseline"
  | "weak"
  | "developing"
  | "untested"
  | "strong"
  | "retry"
  | "target";
export function fact(a: number, b: number) {
  if (![a, b].every((x) => Number.isInteger(x) && x >= 1 && x <= 12))
    throw Error("Operands must be integers from 1 to 12.");
  return {
    id: a + "x" + b,
    a,
    b,
    answer: a * b,
    relationship: Math.min(a, b) + "x" + Math.max(a, b),
  };
}
export type Fact = ReturnType<typeof fact>;
export const facts = Array.from({ length: 144 }, (_, i) =>
  fact(Math.floor(i / 12) + 1, (i % 12) + 1),
);
export const byId = new Map(facts.map((f) => [f.id, f]));
export const parseAnswer = (raw: string) =>
  /^\d{1,6}$/.test(raw) ? Number(raw) : null;
export const multiplication = {
  id: "multiplication",
  questions: facts,
  parse: parseAnswer,
  grade: (f: Fact, r: number) => r === f.answer,
};
export interface Attempt {
  id: string;
  sessionId: string;
  module: "multiplication";
  questionId: string;
  a: number;
  b: number;
  expected: number;
  submitted: number;
  correct: boolean;
  ms: number | null;
  at: number;
  category: Category;
  scoring: 1;
  scheduler: 1;
}
