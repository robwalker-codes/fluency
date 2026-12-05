import { DAY, scoreConfig, scheduleConfig } from "./config";
import type { Attempt } from "./multiplication";
export function median(xs: number[]) {
  if (!xs.length) return null;
  const s = xs.toSorted((a, b) => a - b),
    m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function automaticity(ms: number) {
  const points = scoreConfig.speed;
  if (ms <= points[0][0]) return 1;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [px, py] = points[i - 1];
    if (ms <= x) return py + ((y - py) * (ms - px)) / (x - px);
  }
  return 0;
}
export const validTime = (a: Attempt): a is Attempt & { ms: number } =>
  a.correct && a.ms !== null && Number.isFinite(a.ms) && a.ms >= 0;
export const chronological = (a: Attempt, b: Attempt) =>
  a.at - b.at || a.id.localeCompare(b.id, "en");
export function profile(records: readonly Attempt[], calibration = 1) {
  const rows = [...records].sort(chronological),
    last = rows.at(-1),
    good = rows.filter((a) => a.correct),
    times = good.filter(validTime).map((a) => a.ms);
  const typical = median(times);
  const successfulDays = new Set<number>();
  let streak = 0,
    longestStreak = 0,
    longestGap = 0,
    previous: number | null = null,
    stage = 0,
    due = 0;
  for (const r of rows) {
    if (r.correct) {
      successfulDays.add(Math.floor(r.at / DAY));
      longestStreak = Math.max(longestStreak, ++streak);
      if (previous !== null && r.at >= due) {
        const gap = Math.floor((r.at - previous) / DAY);
        longestGap = Math.max(longestGap, gap);
        if (
          validTime(r) &&
          automaticity(r.ms / calibration) >= scheduleConfig.advanceSpeed
        )
          stage = Math.min(stage + 1, scheduleConfig.intervals.length - 1);
      }
    } else {
      streak = 0;
      stage = Math.max(0, stage - 1);
    }
    // An intervening exposure restarts the retention clock.
    previous = r.correct ? r.at : null;
    due = r.at + scheduleConfig.intervals[stage] * DAY;
  }
  const days = successfulDays.size,
    retention =
      (Math.min(Math.max(days - 1, 0) / (scoreConfig.fullDays - 1), 1) +
        Math.min(longestGap / scoreConfig.fullGap, 1)) /
      2;
  function evidence(count: number) {
    const recent = rows.slice(Math.max(0, count - scoreConfig.recent), count),
      timings = recent.filter(validTime).map((a) => a.ms);
    const recentMs = median(timings),
      speed = recentMs === null ? null : automaticity(recentMs / calibration);
    const recentAccuracy = recent.length
      ? recent.filter((a) => a.correct).length / recent.length
      : 0;
    const composite =
      10 *
      (scoreConfig.accuracyWeight * recentAccuracy +
        scoreConfig.speedWeight * (speed ?? 0) +
        scoreConfig.retentionWeight * retention);
    const mastery =
      recent.length >= scoreConfig.fullRecent &&
      recentAccuracy === 1 &&
      speed === 1 &&
      timings.length >= scoreConfig.fullTimed &&
      days >= scoreConfig.fullDays &&
      longestGap >= scoreConfig.fullGap;
    const cap =
      count < scoreConfig.minimumAttempts
        ? 5
        : days < scoreConfig.minimumDays
          ? 8
          : longestGap < scoreConfig.proficientGap
            ? 9
            : mastery
              ? 10
              : 9.9;
    return {
      value: Math.min(cap, Math.max(0, composite)),
      recentAccuracy,
      recentMs,
      speed,
    };
  }
  const { value, recentAccuracy, recentMs, speed } = evidence(rows.length);
  let score = last ? value : null;
  if (last && !last.correct && good.length) {
    const prefix = rows.findLastIndex((a) => a.correct) + 1;
    // A lapse cannot unlock a higher evidence cap or benefit from a slow response leaving the window.
    score = Math.max(
      0,
      Math.min(
        value,
        evidence(prefix).value - scoreConfig.lapseStep * (rows.length - prefix),
      ),
    );
  }
  return {
    score,
    count: rows.length,
    correct: good.length,
    incorrect: rows.length - good.length,
    accuracy: rows.length ? good.length / rows.length : 0,
    recentAccuracy,
    speed,
    retention,
    typical,
    recentMs,
    days,
    longestGap,
    streak,
    longestStreak,
    interval: scheduleConfig.intervals[stage],
    due: last ? due : null,
    first: rows[0]?.at ?? null,
    last: last?.at ?? null,
    lastWrong: last ? !last.correct : false,
  };
}
export type Profile = ReturnType<typeof profile>;
export const bands = [
  "Not assessed",
  "Weak",
  "Emerging",
  "Developing",
  "Strong",
  "Highly proficient",
  "Mastered",
] as const;
export const classify = (s: number | null) =>
  bands[
    s === null
      ? 0
      : s < 3
        ? 1
        : s < 5
          ? 2
          : s < 7
            ? 3
            : s < 9
              ? 4
              : s < 10
                ? 5
                : 6
  ];
export const displayScore = (s: number | null) =>
  s === null ? "—" : (Math.floor((s + 1e-10) * 10) / 10).toFixed(1);
