import { multiplicationModule } from "../domain/module";
import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import {
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronRight,
  CircleCheck,
  Clock3,
  CornerDownLeft,
  Delete,
  Grid2X2,
  Keyboard,
  Pause,
  Play,
  Target,
  X,
} from "lucide-react";
import {
  byId,
  facts,
  median,
  validTime,
  parseAnswer,
  profile,
  bands,
  classify,
  type Attempt,
} from "../domain/learning";
import type { Learning } from "../services/useLearning";
import { Heading, Metrics, pct, seconds } from "./shared";
function tone(correct: boolean) {
  try {
    const ctx = new AudioContext(),
      o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.value = correct ? 660 : 300;
    g.gain.setValueAtTime(0.045, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.13);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.14);
    o.onended = () => {
      void ctx.close();
    };
  } catch {
    /* optional audio */
  }
}
export function Practice({
  l,
  progress,
  finish,
}: {
  l: Learning;
  progress: () => void;
  finish: () => void;
}) {
  const { session: s, data, stats, prefs } = l;
  const [input, setInput] = useState(""),
    [feedback, setFeedback] = useState<Attempt | null>(null),
    [pending, setPending] = useState(false);
  const lock = useRef(false),
    inputRef = useRef<HTMLInputElement>(null),
    start = useRef(0),
    timed = useRef(false),
    key = s?.token;
  useLayoutEffect(() => {
    if (s?.status !== "active" || feedback) return;
    setInput("");
    start.current = performance.now();
    timed.current =
      document.visibilityState !== "hidden" && document.hasFocus();
    inputRef.current?.focus({ preventScroll: true });
    const interrupt = () => {
      timed.current = false;
    };
    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", interrupt);
    return () => {
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("visibilitychange", interrupt);
    };
  }, [key, s?.status, feedback]);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(
      () => {
        setFeedback(null);
        lock.current = false;
      },
      feedback.correct ? prefs.feedback : Math.max(1900, prefs.feedback * 2),
    );
    return () => clearTimeout(timer);
  }, [feedback, prefs.feedback]);
  async function submit() {
    const n = parseAnswer(input);
    if (n === null || lock.current || !s || s.status !== "active") return;
    lock.current = true;
    setPending(true);
    const ms = Math.round(performance.now() - start.current);
    const a = await l.answer(n, timed.current && ms <= 86400000 ? ms : null);
    setPending(false);
    if (a) {
      setFeedback(a);
      if (prefs.audio) tone(a.correct);
      if (prefs.haptic) navigator.vibrate?.(a.correct ? 25 : [25, 50, 25]);
    } else lock.current = false;
  }
  const latest = data?.sessions.at(-1);
  const session = s ?? (latest?.status === "finished" ? latest : undefined);
  const rows = useMemo(
    () => data?.attempts.filter((a) => a.sessionId === session?.id) ?? [],
    [data?.attempts, session?.id],
  );
  const { correct, typical } = useMemo(
    () => ({
      correct: rows.filter((a) => a.correct).length,
      typical: median(rows.filter(validTime).map((a) => a.ms)),
    }),
    [rows],
  );
  const count = rows.length;
  const q = byId.get(feedback?.questionId ?? s?.qid ?? "1x1")!,
    paused = s?.status === "paused",
    limit = session?.limit ?? prefs.length;
  const assessed = [...stats.values()].filter((p) => p.count).length;
  const current = feedback ? count : count + 1;
  function digit(d: string) {
    if (!lock.current) {
      setInput((v) => (v.length < 6 ? v + d : v));
      inputRef.current?.focus({ preventScroll: true });
    }
  }
  const active = !!s || !!feedback;
  return (
    <>
      <Heading
        eyebrow="Learning workspace"
        title="Practice studio"
        subtitle="Build accuracy and automatic recall, one fact at a time."
        action={
          s && !feedback ? (
            <button
              className="outline"
              onClick={() => {
                l.interrupt(s);
                void l.save({
                  sessions: [{ ...s, status: paused ? "active" : "paused" }],
                });
              }}
            >
              {paused ? <Play /> : <Pause />}
              {paused ? "Resume session" : "Pause session"}
            </button>
          ) : undefined
        }
      />
      <div className="studio">
        <div className="workcard">
          {active && !paused ? (
            <>
              <div className="problem">
                <div className="contours" aria-hidden="true" />
                <div className="problem-head">
                  <span>
                    <span className="live-dot" />{" "}
                    {s?.target ? "Focused practice" : "Adaptive practice"}
                  </span>
                  <span className="op-badge">
                    <X size={13} /> Multiplication
                  </span>
                </div>
                <div className="equation-area">
                  <div className="qnumber">
                    QUESTION {String(current).padStart(2, "0")}{" "}
                    {limit ? "OF " + String(limit).padStart(2, "0") : ""}
                  </div>
                  <div
                    className="equation"
                    role="math"
                    aria-label={q.a + " times " + q.b}
                  >
                    {q.a} <b>×</b> {q.b}
                  </div>
                </div>
              </div>
              <form
                className="answer-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <div className="input-label">
                  <label htmlFor="answer">Your answer</label>
                  <span>
                    <Keyboard size={15} /> Keyboard supported
                  </span>
                </div>
                <div
                  className={
                    "answer-input " +
                    (feedback ? (feedback.correct ? "right" : "wrong") : "")
                  }
                >
                  <input
                    id="answer"
                    ref={inputRef}
                    type="text"
                    inputMode="none"
                    autoComplete="off"
                    maxLength={6}
                    placeholder="Enter a number"
                    value={input}
                    readOnly={!!feedback || pending}
                    onChange={(e) => {
                      if (/^\d{0,6}$/.test(e.target.value))
                        setInput(e.target.value);
                    }}
                    onPaste={(e) => {
                      if (parseAnswer(e.clipboardData.getData("text")) === null)
                        e.preventDefault();
                    }}
                  />
                  <span role="status">
                    {feedback ? (
                      feedback.correct ? (
                        <>
                          <Check size={16} />{" "}
                          {multiplicationModule.feedback(feedback)}
                        </>
                      ) : (
                        multiplicationModule.feedback(feedback)
                      )
                    ) : null}
                  </span>
                </div>
                <div className="keypad">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => digit(d)}
                      disabled={pending || !!feedback}
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Backspace"
                    disabled={pending || !!feedback}
                    onClick={() => {
                      setInput((v) => v.slice(0, -1));
                      inputRef.current?.focus();
                    }}
                  >
                    <Delete />
                  </button>
                  <button
                    type="button"
                    disabled={pending || !!feedback}
                    onClick={() => digit("0")}
                  >
                    0
                  </button>
                  <button
                    className="submit"
                    aria-label="Submit answer"
                    disabled={pending || !!feedback}
                  >
                    <CornerDownLeft /> Enter
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="session-result">
              <span className="feature-icon">
                {paused ? <Pause /> : s ? <Play /> : <CircleCheck />}
              </span>
              <h2>
                {paused
                  ? "Session paused"
                  : session
                    ? "Session complete"
                    : "Ready to practise?"}
              </h2>
              <p>
                {paused
                  ? "Your answers are saved. Resume when you’re ready."
                  : session
                    ? "Your practice has been recorded on this device."
                    : "Start with one multiplication fact."}
              </p>
              {session && !paused ? (
                <>
                  <Metrics
                    items={[
                      ["Questions answered", count],
                      ["Correct answers", correct],
                      ["Accuracy", count ? pct(correct / count) : "—"],
                      ["Median correct time", seconds(typical)],
                      [
                        "Competencies improved",
                        new Set(
                          rows
                            .filter(
                              (a) =>
                                (stats.get(a.questionId)?.score ?? 0) >
                                (profile(
                                  (data?.groups.get(a.questionId) ?? []).filter(
                                    (x) => x.sessionId !== session.id,
                                  ),
                                  prefs.calibration,
                                ).score ?? 0),
                            )
                            .map((a) => a.questionId),
                        ).size,
                      ],
                      [
                        "Newly mastered",
                        new Set(
                          rows
                            .filter(
                              (a) =>
                                stats.get(a.questionId)?.score === 10 &&
                                profile(
                                  (data?.groups.get(a.questionId) ?? []).filter(
                                    (x) => x.sessionId !== session.id,
                                  ),
                                  prefs.calibration,
                                ).score !== 10,
                            )
                            .map((a) => a.questionId),
                        ).size,
                      ],
                    ]}
                  />
                  <p>
                    Further practice ·{" "}
                    {[
                      ...new Set(
                        rows
                          .filter((a) => !a.correct)
                          .map((a) => a.a + " × " + a.b),
                      ),
                    ].join(", ") || "No missed facts"}
                  </p>
                </>
              ) : null}
              <button
                className="primary"
                onClick={() =>
                  paused && s
                    ? void l.save({ sessions: [{ ...s, status: "active" }] })
                    : void l.start()
                }
              >
                <Play />
                {paused ? "Resume practice" : "Start session"}
              </button>
              {paused && s ? (
                <div className="actions">
                  <button
                    className="textbtn"
                    onClick={() =>
                      void l.save({
                        sessions: [
                          {
                            ...s,
                            status: "finished",
                            end: Math.max(
                              Date.now(),
                              s.start,
                              rows.at(-1)?.at ?? 0,
                            ),
                          },
                        ],
                      })
                    }
                  >
                    Finish session here
                  </button>
                  <button
                    className="textbtn danger"
                    onClick={() =>
                      void l.save({
                        sessions: [
                          {
                            ...s,
                            status: "abandoned",
                            end: Math.max(
                              Date.now(),
                              s.start,
                              rows.at(-1)?.at ?? 0,
                            ),
                          },
                        ],
                      })
                    }
                  >
                    Abandon session
                  </button>
                </div>
              ) : (
                <button className="textbtn" onClick={finish}>
                  View progress <ChevronRight />
                </button>
              )}
            </div>
          )}
        </div>
        <aside>
          <section className="panel overview">
            <header>
              <span className="icon-tile">
                <AudioLines />
              </span>
              <h2>Session overview</h2>
            </header>
            <div className="progress-label">
              <span>Session progress</span>
              <strong>
                {count} <em>/ {limit || "∞"}</em>
              </strong>
            </div>
            <progress
              value={count}
              max={limit || Math.max(count + 1, 20)}
              aria-label="Session progress"
            />
            <div className="stat-line">
              <Target />
              <span>Accuracy</span>
              <strong>{count ? pct(correct / count) : "—"}</strong>
            </div>
            <div className="stat-line">
              <CircleCheck />
              <span>Correct answers</span>
              <strong>{correct}</strong>
            </div>
            <div className="stat-line">
              <Clock3 />
              <span>Typical recall</span>
              <strong>{seconds(typical)}</strong>
            </div>
          </section>
          <section className="panel map-panel">
            <header>
              <span className="icon-tile">
                <Grid2X2 />
              </span>
              <h2>Fact coverage</h2>
            </header>
            <div
              className="mini-map"
              role="img"
              aria-label={assessed + " of 144 facts assessed"}
            >
              {facts.map((f) => (
                <i
                  key={f.id}
                  className={
                    "band-" +
                    bands.indexOf(classify(stats.get(f.id)?.score ?? null))
                  }
                />
              ))}
            </div>
            <div className="coverage-label">
              <strong>
                {assessed} <em>/ 144 facts</em>
              </strong>
              <span>{pct(assessed / 144)} assessed</span>
            </div>
            <button className="map-link" onClick={progress}>
              Explore progress <ArrowUpRight />
            </button>
          </section>
        </aside>
      </div>
    </>
  );
}
