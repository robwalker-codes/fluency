import { DAY, scheduleConfig } from "./config";
import {
  byId,
  facts,
  type Fact,
  type Attempt,
  type Category,
} from "./multiplication";
import { profile } from "./scoring";
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function groupRows(rows: readonly Attempt[]) {
  const groups = new Map<string, Attempt[]>();
  for (const a of rows) {
    const g = groups.get(a.questionId);
    if (g) g.push(a);
    else groups.set(a.questionId, [a]);
  }
  return groups;
}
export function profiles(rows: readonly Attempt[], cal = 1) {
  const groups = groupRows(rows);
  return new Map(
    facts.map((q) => [q.id, profile(groups.get(q.id) ?? [], cal)]),
  );
}
function pick<T>(values: T[], weight: (v: T) => number, rng: () => number) {
  const w = values.map(weight);
  let cursor = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    cursor -= w[i];
    if (cursor < 0) return values[i];
  }
  return values[values.length - 1];
}
export function selectQuestion(
  history: readonly Attempt[],
  now: number,
  rng: () => number,
  target: string | null = null,
  stats = profiles(history),
): { q: Fact; category: Category } {
  const c = scheduleConfig,
    tail = history.slice(-c.retryWindow - 2);
  const blocked = new Set(tail.slice(-c.gap).map((a) => a.questionId));
  const pool = facts.filter((f) => !blocked.has(f.id));
  // Oldest eligible lapse first, including the preceding session. An intervening re-test cancels that lapse.
  for (let i = 0; i < tail.length - c.retryAfter; i++) {
    const r = tail[i];
    if (
      !r.correct &&
      !blocked.has(r.questionId) &&
      !tail.slice(i + 1).some((x) => x.questionId === r.questionId)
    )
      return { q: byId.get(r.questionId)!, category: "retry" };
  }
  const targets = pool.filter((f) => f.id === target || String(f.a) === target);
  if (targets.length && rng() < c.targetChance)
    return { q: pick(targets, () => 1, rng), category: "target" };
  const categoryOf = (q: Fact) => {
    const s = stats.get(q.id)!.score;
    return s === null
      ? "untested"
      : s < 5
        ? "weak"
        : s < 7
          ? "developing"
          : "strong";
  };
  const baseline = history.length < c.baseline;
  const cats = (Object.keys(c.weights) as (keyof typeof c.weights)[]).filter(
    (k) => pool.some((q) => categoryOf(q) === k),
  );
  const category =
    baseline && cats.includes("untested")
      ? "untested"
      : pick(cats, (k) => c.weights[k], rng);
  const q = pick(
    pool.filter((q) => categoryOf(q) === category),
    (f) => {
      const p = stats.get(f.id)!,
        rev = stats.get(f.b + "x" + f.a)!;
      const overdue =
        p.due === null
          ? 0
          : Math.min(
              c.maxOverdue,
              Math.max(0, now - p.due) / (DAY * p.interval),
            );
      const age =
        p.last === null
          ? 1
          : Math.min(1, Math.max(now - p.last, 0) / (p.interval * DAY));
      return (
        (1 +
          age +
          overdue * c.overdueBoost +
          Number(p.lastWrong) * c.mistakeBoost +
          1 -
          p.recentAccuracy +
          1 -
          (p.speed ?? 0) +
          (1 - (p.score ?? 0) / 10) +
          c.reverseBias * (1 - (rev.score ?? 0) / 10)) /
        ((1 + p.count) ** c.exposurePower *
          (tail.slice(-c.recent).some((x) => x.questionId === f.id) ? 2 : 1))
      );
    },
    rng,
  );
  return { q, category: baseline ? "baseline" : category };
}
