import { useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Grid2X2, Target } from "lucide-react";
import {
  byId,
  bands,
  classify,
  displayScore,
  DAY,
  facts,
  groupRows,
  median,
  profile,
  validTime,
  type Attempt,
  type Profile,
} from "../domain/learning";
import type { Learning } from "../services/useLearning";
import { Heading, Metrics, date, pct, seconds } from "./shared";
type Point = { at: number; v: number | null };
function Chart({
  title,
  points,
  format = (v: number) => String(Math.round(v * 10) / 10),
  max,
}: {
  title: string;
  points: Point[];
  format?: (v: number) => string;
  max?: number;
}) {
  const values = points.filter(
      (x): x is { at: number; v: number } => x.v !== null,
    ),
    last = values.at(-1),
    high = max ?? values.reduce((m, p) => Math.max(m, p.v), 1),
    low = points[0]?.at ?? 0,
    span = Math.max(1, (points.at(-1)?.at ?? 0) - low);
  return (
    <section className="chart">
      <h3>{title}</h3>
      <b>{last ? format(last.v) : "—"}</b>
      {last ? (
        <>
          <svg
            viewBox="0 0 300 74"
            role="img"
            aria-label={
              title +
              ", " +
              values.length +
              " observations. Latest " +
              format(last.v)
            }
          >
            <path d="M4 68H296 M4 35H296" stroke="var(--line)" fill="none" />
            {values.map((p, i) => (
              <circle
                key={i}
                cx={4 + (292 * (p.at - low)) / span}
                cy={68 - (62 * p.v) / high}
                r="3"
                fill="var(--accent)"
              >
                <title>{date(p.at) + " · " + format(p.v)}</title>
              </circle>
            ))}
          </svg>
          <small>
            {date(low)} – {date(last.at)}
          </small>
        </>
      ) : (
        <p>Available after practice.</p>
      )}
    </section>
  );
}
function Matrix({ l, open }: { l: Learning; open: (id: string) => void }) {
  const ns = Array.from({ length: 12 }, (_, i) => i + 1);
  return (
    <section className="panel wide">
      <header>
        <span className="icon-tile">
          <Grid2X2 />
        </span>
        <div>
          <h2>Competency matrix</h2>
          <p>Select a fact to inspect its evidence.</p>
        </div>
      </header>
      <div className="scroll">
        <table className="matrix">
          <caption className="sr">
            Ordered multiplication facts and current competency
          </caption>
          <thead>
            <tr>
              <th>×</th>
              {ns.map((n) => (
                <th key={n} scope="col">
                  {n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ns.map((a) => (
              <tr key={a}>
                <th scope="row">{a}</th>
                {ns.map((b) => {
                  const id = a + "x" + b,
                    p = l.stats.get(id)!,
                    label = classify(p.score);
                  return (
                    <td key={b}>
                      <button
                        className={"band-" + bands.indexOf(label)}
                        aria-label={
                          a +
                          " times " +
                          b +
                          ", " +
                          label +
                          ", " +
                          displayScore(p.score)
                        }
                        onClick={() => open(id)}
                      >
                        {displayScore(p.score)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="legend">
        {bands.map((s, i) => (
          <span key={s}>
            <i className={"band-" + i} />
            {s}
          </span>
        ))}
      </div>
    </section>
  );
}
const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
function history(rows: Attempt[], cal: number) {
  const days = new Map<number, Attempt[]>();
  for (const a of rows) {
    const day = Math.floor(a.at / DAY) * DAY;
    const d = days.get(day);
    if (d) d.push(a);
    else days.set(day, [a]);
  }
  const groups = new Map<string, Attempt[]>(),
    scores = new Map<string, Profile>();
  return [...days]
    .sort(([a], [b]) => a - b)
    .map(([at, items]) => {
      for (const [id, more] of groupRows(items)) {
        const group = groups.get(id) ?? [];
        for (const a of more) group.push(a);
        groups.set(id, group);
        scores.set(id, profile(group, cal));
      }
      const ps = [...scores.values()];
      return {
        at,
        competency: mean(ps.map((x) => x.score!)),
        coverage: ps.length / 144,
        mastered: ps.filter((p) => p.score === 10).length,
        accuracy: items.filter((a) => a.correct).length / items.length,
        ms: median(items.filter(validTime).map((a) => a.ms)),
        activity: items.length,
      };
    });
}
function History({ l }: { l: Learning }) {
  const [period, setPeriod] = useState(30),
    rows = l.data!.attempts;
  const all = useMemo(
    () => history(rows, l.prefs.calibration),
    [rows, l.prefs.calibration],
  );
  const cut = Math.floor(Date.now() / DAY) * DAY - (period - 1) * DAY,
    d = all.filter((x) => period === 0 || x.at >= cut);
  return (
    <section className="panel wide">
      <header>
        <h2>Practice history</h2>
        <select
          aria-label="Historical period"
          value={period}
          onChange={(e) => setPeriod(+e.target.value)}
        >
          {[7, 30, 90, 0].map((x) => (
            <option key={x} value={x}>
              {x ? "Last " + x + " days" : "All time"}
            </option>
          ))}
        </select>
      </header>
      <p>
        Each point is a practice day (UTC). Scores use your current calibration.
      </p>
      <div className="charts">
        {(
          [
            ["competency", "Mean assessed competency", 10],
            ["coverage", "Assessment coverage", 1],
            ["accuracy", "Daily accuracy", 1],
            ["ms", "Median correct time", undefined],
            ["mastered", "Mastered facts", 144],
            ["activity", "Answers per day", undefined],
          ] as const
        ).map(([key, title, max]) => (
          <Chart
            key={key}
            title={title}
            max={max}
            points={d.map((x) => ({ at: x.at, v: x[key] }))}
            format={
              key === "coverage" || key === "accuracy"
                ? pct
                : key === "ms"
                  ? seconds
                  : undefined
            }
          />
        ))}
      </div>
    </section>
  );
}
function Tables({ l, train }: { l: Learning; train: (id: string) => void }) {
  return (
    <section className="panel wide">
      <h2>Times tables</h2>
      <div className="scroll">
        <table className="data-table">
          <thead>
            <tr>
              {[
                "Table",
                "Mean score",
                "Coverage",
                "Accuracy",
                "Recall",
                "Mastered",
                "Practice",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
              const fs = facts.filter((f) => f.a === n),
                ps = fs.map((f) => l.stats.get(f.id)!).filter((p) => p.count),
                rows = fs.flatMap((f) => l.data!.groups.get(f.id) ?? []);
              return (
                <tr key={n}>
                  <th>{n}×</th>
                  <td>{displayScore(mean(ps.map((p) => p.score!)))}</td>
                  <td>{ps.length}/12</td>
                  <td>
                    {rows.length
                      ? pct(rows.filter((a) => a.correct).length / rows.length)
                      : "—"}
                  </td>
                  <td>
                    {seconds(median(rows.filter(validTime).map((a) => a.ms)))}
                  </td>
                  <td>{ps.filter((p) => p.score === 10).length}</td>
                  <td>
                    <button
                      className="textbtn"
                      aria-label={"Practise table " + n}
                      onClick={() => train(String(n))}
                    >
                      Practise <ArrowUpRight />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function Detail({
  id,
  l,
  back,
  train,
}: {
  id: string;
  l: Learning;
  back: () => void;
  train: (id: string) => void;
}) {
  const q = byId.get(id)!,
    p = l.stats.get(id)!,
    rows = l.data!.groups.get(id) ?? [],
    [limit, setLimit] = useState(30);
  const series = useMemo(() => {
    const out: { at: number; score: number | null; accuracy: number }[] = [];
    const stride = Math.max(1, Math.ceil(rows.length / 100));
    for (let i = 0; i < rows.length; i++) {
      if (i % stride === 0 || i === rows.length - 1) {
        const s = profile(rows.slice(0, i + 1), l.prefs.calibration);
        out.push({
          at: rows[i].at,
          score: s.score,
          accuracy: s.recentAccuracy,
        });
      }
    }
    return out;
  }, [rows, l.prefs.calibration]);
  return (
    <>
      <button className="back textbtn" onClick={back}>
        <ArrowLeft /> All progress
      </button>
      <Heading
        eyebrow="Fact analysis"
        title={q.a + " × " + q.b + " = " + q.answer}
        subtitle={
          classify(p.score) + " · Competency " + displayScore(p.score) + " / 10"
        }
        action={
          <button className="primary" onClick={() => train(id)}>
            <Target /> Practise this fact
          </button>
        }
      />
      <section className="panel wide">
        <h2>Competency evidence</h2>
        <p>
          {!p.count
            ? "Answer this fact during practice to establish a baseline."
            : p.score === 10
              ? "Fast, accurate recall has been demonstrated across at least 30 days."
              : p.recentAccuracy < 0.9
                ? "Recent errors are reducing the accuracy component. Accurate retrieval will raise it."
                : (p.speed ?? 0) < 0.8
                  ? "Accuracy is established. Faster uninterrupted recalls will strengthen automaticity."
                  : "Recall is accurate and fast. Successful spaced reviews provide the remaining retention evidence."}
        </p>
        <Metrics
          items={[
            ["Recent accuracy", p.count ? pct(p.recentAccuracy) : "—"],
            ["Automaticity", p.speed === null ? "—" : pct(p.speed)],
            ["Retention", p.count ? pct(p.retention) : "—"],
            ["Attempts", p.count],
            ["Lifetime accuracy", p.count ? pct(p.accuracy) : "—"],
            ["Typical recall", seconds(p.typical)],
            ["Current / best correct run", p.streak + " / " + p.longestStreak],
            ["Successful days", p.days],
            ["Longest retention", p.longestGap + " days"],
            ["Review interval", p.count ? p.interval + " days" : "—"],
            ["Next review", date(p.due)],
            ["First assessed", date(p.first)],
            ["Last assessed", date(p.last)],
          ]}
        />
      </section>
      <div className="charts">
        <Chart
          title="Competency"
          max={10}
          points={series.map((x) => ({ at: x.at, v: x.score }))}
        />
        <Chart
          title="Recent accuracy"
          max={1}
          format={pct}
          points={series.map((x) => ({ at: x.at, v: x.accuracy }))}
        />
        <Chart
          title="Response time"
          format={seconds}
          points={rows.slice(-100).map((a) => ({ at: a.at, v: a.ms }))}
        />
      </div>
      <section className="panel wide">
        <h2>Attempt history</h2>
        {!rows.length ? (
          <p>No attempts yet.</p>
        ) : (
          <>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date (UTC)</th>
                  <th>Answer</th>
                  <th>Result</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .slice(-limit)
                  .reverse()
                  .map((a) => (
                    <tr key={a.id}>
                      <td>{date(a.at)}</td>
                      <td>{a.submitted}</td>
                      <td>{a.correct ? "Correct" : "Incorrect"}</td>
                      <td>{seconds(a.ms)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {limit < rows.length && (
              <button className="outline" onClick={() => setLimit(limit + 50)}>
                Show earlier attempts
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}
export function Progress({
  l,
  train,
}: {
  l: Learning;
  train: (id: string) => void;
}) {
  const [id, setId] = useState<string | null>(null),
    [tab, setTab] = useState("Overview");
  const d = l.data!,
    ps = [...l.stats.values()].filter((p) => p.count),
    scores = ps.map((p) => p.score!),
    rows = d.attempts,
    recent = rows.slice(-10);
  if (id)
    return <Detail id={id} l={l} train={train} back={() => setId(null)} />;
  return (
    <>
      <Heading
        eyebrow="Learning workspace"
        title="Your progress"
        subtitle="A view of your recall, coverage and long-term retention."
      />
      <div className="tabs">
        {["Overview", "Times tables", "History"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Overview" ? (
        <>
          <section className="panel wide">
            <h2>Learning summary</h2>
            <Metrics
              items={[
                ["Mean score · assessed", displayScore(mean(scores))],
                [
                  "Coverage-adjusted score",
                  displayScore(scores.reduce((a, b) => a + b, 0) / 144),
                ],
                ["Facts assessed", pct(ps.length / 144)],
                ["Mastered", scores.filter((s) => s === 10).length + " / 144"],
                [
                  "Strong or highly proficient",
                  scores.filter((s) => s >= 7 && s < 10).length,
                ],
                ["Requiring improvement", scores.filter((s) => s < 5).length],
                [
                  "Lifetime accuracy",
                  rows.length
                    ? pct(rows.filter((a) => a.correct).length / rows.length)
                    : "—",
                ],
                [
                  "Recent accuracy",
                  recent.length
                    ? pct(
                        recent.filter((x) => x.correct).length / recent.length,
                      )
                    : "—",
                ],
                [
                  "Typical correct time",
                  seconds(median(rows.filter(validTime).map((a) => a.ms))),
                ],
                ["Questions answered", rows.length],
                [
                  "Measured practice time",
                  Math.round(rows.reduce((n, a) => n + (a.ms ?? 0), 0) / 1000) +
                    " s",
                ],
              ]}
            />
          </section>
          <Matrix
            l={l}
            open={(x) => {
              setId(x);
              window.scrollTo(0, 0);
            }}
          />
        </>
      ) : tab === "History" ? (
        <History l={l} />
      ) : (
        <Tables l={l} train={train} />
      )}
    </>
  );
}
