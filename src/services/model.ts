import { multiplicationModule } from "../domain/module";
import { type Category, type Attempt, type Profile } from "../domain/learning";
export interface Prefs {
  length: number;
  theme: "light" | "dark" | "system";
  audio: boolean;
  haptic: boolean;
  feedback: number;
  calibration: number;
  focus: string | null;
  backupAt: number | null;
  backupCount: number;
}
export const defaults: Prefs = {
  length: 20,
  theme: "system",
  audio: false,
  haptic: false,
  feedback: 900,
  calibration: 1,
  focus: null,
  backupAt: null,
  backupCount: 0,
};
export interface Session {
  id: string;
  start: number;
  end: number | null;
  status: "active" | "paused" | "finished" | "abandoned";
  limit: number;
  count: number;
  qid: string;
  token: string;
  category: Category;
  target: string | null;
}
export interface Snapshot {
  attempts: Attempt[];
  sessions: Session[];
  prefs: Prefs;
  revision: number;
}
export const currentSession = (sessions: Session[]) =>
  sessions.find((s) => s.status === "active" || s.status === "paused");
export function newSession(
  rows: Attempt[],
  _sessions: Session[],
  prefs: Prefs,
  target: string | null,
  rng = Math.random,
  stats?: Map<string, Profile>,
): Session {
  const start = Date.now(),
    { q, category } = multiplicationModule.select({
      history: rows,
      now: start,
      random: rng,
      target,
      profiles: stats,
    });
  return {
    id: crypto.randomUUID(),
    start,
    end: null,
    status: "active",
    limit: prefs.length,
    count: 0,
    qid: q.id,
    token: crypto.randomUUID(),
    category,
    target,
  };
}
export function nextSession(
  s: Session,
  rows: Attempt[],
  stats: Map<string, Profile>,
  now: number,
): Session {
  const count = s.count + 1;
  if (s.limit && count >= s.limit)
    return { ...s, count, status: "finished", end: now };
  const { q, category } = multiplicationModule.select({
    history: rows,
    now,
    random: Math.random,
    target: s.target,
    profiles: stats,
  });
  return { ...s, count, qid: q.id, category, token: crypto.randomUUID() };
}
