import { z } from "zod";
import { byId, chronological } from "../domain/learning";
import { type Snapshot, type Session } from "../services/model";
export const maxBytes = 100 * 1024 * 1024;
const int = z.number().int().safe(),
  time = int.min(0).max(8640000000000000),
  id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const qid = z.string().refine((k) => byId.has(k)),
  target = z.union([qid, z.string().regex(/^(?:[1-9]|1[0-2])$/)]).nullable(),
  limit = z.union([z.literal(0), z.literal(10), z.literal(20), z.literal(30)]);
const category = z.enum([
  "baseline",
  "weak",
  "developing",
  "untested",
  "strong",
  "retry",
  "target",
]);
const prefs = z.strictObject({
  length: limit,
  theme: z.enum(["light", "dark", "system"]),
  audio: z.boolean(),
  haptic: z.boolean(),
  feedback: z.union([z.literal(600), z.literal(900), z.literal(1600)]),
  calibration: z.union([z.literal(1), z.literal(1.5), z.literal(2)]),
  focus: target,
  backupAt: time.nullable(),
  backupCount: int.min(0),
});
const operand = int.min(1).max(12);
const attempt = z
  .strictObject({
    id,
    sessionId: id,
    module: z.literal("multiplication"),
    questionId: qid,
    a: operand,
    b: operand,
    expected: int,
    submitted: int.min(0).max(999999),
    correct: z.boolean(),
    ms: z.number().finite().min(0).max(86400000).nullable(),
    at: time,
    category,
    scoring: z.literal(1),
    scheduler: z.literal(1),
  })
  .refine(
    (a) =>
      a.questionId === a.a + "x" + a.b &&
      a.expected === a.a * a.b &&
      a.correct === (a.expected === a.submitted),
    "Inconsistent answer",
  );
const session = z
  .strictObject({
    id,
    start: time,
    end: time.nullable(),
    status: z.enum(["active", "paused", "finished", "abandoned"]),
    limit,
    count: int.min(0),
    qid,
    token: id,
    category,
    target,
  })
  .refine(
    (s) =>
      (s.end === null) === (s.status === "active" || s.status === "paused") &&
      (s.end === null || s.end >= s.start) &&
      (!s.limit || s.count <= s.limit),
  );
const schema = z.strictObject({
  app: z.literal("fluency"),
  format: z.literal(1),
  schema: z.literal(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  scoring: z.literal(1),
  scheduler: z.literal(1),
  exportedAt: z.iso.datetime(),
  prefs,
  attempts: z.array(attempt).max(300000),
  sessions: z.array(session).max(100000),
});
export type Backup = z.infer<typeof schema>;
export function encode(data: Snapshot, at: number) {
  return JSON.stringify(
    {
      app: "fluency",
      format: 1,
      schema: 1,
      version: "1.0.0",
      scoring: 1,
      scheduler: 1,
      exportedAt: new Date(at).toISOString(),
      prefs: data.prefs,
      attempts: data.attempts,
      sessions: data.sessions,
    },
    null,
    2,
  );
}
export function decode(raw: string): Backup {
  if (new Blob([raw]).size > maxBytes) throw Error("Backup exceeds 100 MiB.");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw Error("Invalid JSON backup.");
  }
  const result = schema.safeParse(value);
  if (!result.success)
    throw Error(
      "Invalid or unsupported backup at " +
        result.error.issues[0].path.join(".") +
        ".",
    );
  const b = result.data;
  validateReferences(b);
  return b;
}
function validateReferences(b: Pick<Snapshot, "sessions" | "attempts">) {
  const sessions = new Map(b.sessions.map((s) => [s.id, s]));
  const ids = new Set<string>(),
    counts = new Map<string, number>();
  let active = 0;
  for (const s of b.sessions) {
    if (counts.has(s.id)) throw Error("Duplicate session identifier.");
    counts.set(s.id, 0);
    if (s.end === null) active++;
  }
  if (active > 1) throw Error("Multiple open sessions.");
  for (const a of b.attempts) {
    if (ids.has(a.id) || !counts.has(a.sessionId))
      throw Error("Duplicate attempt or missing session.");
    const s = sessions.get(a.sessionId)!;
    if (a.at < s.start || (s.end !== null && a.at > s.end))
      throw Error("Attempt outside session dates.");
    ids.add(a.id);
    counts.set(a.sessionId, counts.get(a.sessionId)! + 1);
  }
  for (const s of b.sessions) {
    if (
      s.count !== counts.get(s.id) ||
      (s.end === null &&
        (ids.has(s.token) || (s.limit > 0 && s.count >= s.limit)))
    )
      throw Error("Inconsistent session state.");
  }
}
function mergeRows<T extends { id: string }>(local: T[], incoming: T[]) {
  const m = new Map(local.map((x) => [x.id, x]));
  for (const x of incoming) {
    const old = m.get(x.id);
    if (
      old &&
      Object.keys(x).some((k) => x[k as keyof T] !== old[k as keyof T])
    )
      throw Error("Identifier conflict. Both histories have been preserved.");
    m.set(x.id, x);
  }
  return [...m.values()];
}
export function combine(data: Snapshot, b: Backup) {
  const sessions: Session[] = mergeRows(data.sessions, b.sessions),
    attempts = mergeRows(data.attempts, b.attempts).sort(chronological);
  validateReferences({ attempts, sessions });
  return { attempts, sessions, prefs: data.prefs };
}
