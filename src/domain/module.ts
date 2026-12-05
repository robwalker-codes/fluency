import { multiplication, type Attempt, type Fact } from "./multiplication";
import { profile, type Profile } from "./scoring";
import { selectQuestion } from "./scheduler";
import { scoreConfig } from "./config";
/** Modules can generate a new prompt for every draw and grade any parsed response type. */
export interface TrainingModule<Q, A, E, P, C, Selection> {
  id: string;
  parse: (raw: string) => A | null;
  grade: (q: Q, answer: A) => boolean;
  assess: (evidence: readonly E[], calibration: number) => P;
  select: (context: C) => Selection;
  feedback: (attempt: E) => string;
  timingCurve: readonly (readonly [number, number])[];
}
type SelectionContext = {
  history: readonly Attempt[];
  now: number;
  random: () => number;
  target: string | null;
  profiles?: Map<string, Profile>;
};
export const multiplicationModule: TrainingModule<
  Fact,
  number,
  Attempt,
  Profile,
  SelectionContext,
  ReturnType<typeof selectQuestion>
> = {
  ...multiplication,
  assess: profile,
  select: (c) =>
    selectQuestion(c.history, c.now, c.random, c.target, c.profiles),
  feedback: (a) =>
    a.correct ? "Correct" : a.submitted + " · Correct answer " + a.expected,
  timingCurve: scoreConfig.speed,
};
