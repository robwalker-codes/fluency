import { multiplicationModule } from "../domain/module";
import { useEffect, useMemo, useRef, useState } from "react";
import { Store, type Change } from "../data/store";
import {
  byId,
  groupRows,
  facts,
  type Profile,
  type Attempt,
} from "../domain/learning";
import {
  currentSession,
  defaults,
  newSession,
  nextSession,
  type Snapshot,
  type Prefs,
  type Session,
} from "./model";
const store = new Store();
const profileCache = new WeakMap<Attempt[], Map<number, Profile>>();
const empty: Attempt[] = [];
function cached(rows: Attempt[], cal: number) {
  let c = profileCache.get(rows);
  if (!c) {
    c = new Map();
    profileCache.set(rows, c);
  }
  if (!c.has(cal)) c.set(cal, multiplicationModule.assess(rows, cal));
  return c.get(cal)!;
}
type State = Snapshot & { groups: Map<string, Attempt[]> };
const fromSnapshot = (s: Snapshot): State => ({
  ...s,
  groups: groupRows(s.attempts),
});
export function useLearning() {
  const [data, setData] = useState<State | null>(null),
    [error, setError] = useState(""),
    channel = useRef<BroadcastChannel | null>(null),
    locked = useRef(false),
    invalid = useRef(new Set<string>());
  async function reload() {
    const d = await store.read();
    const s = currentSession(d.sessions);
    if (s) invalid.current.add(s.token);
    setData(fromSnapshot(d));
  }
  useEffect(() => {
    let alive = true;
    async function init() {
      try {
        const d = await store.read();
        if (!alive) return;
        const s = currentSession(d.sessions);
        if (s) invalid.current.add(s.token);
        if (!d.sessions.length && d.revision === 0) {
          const first = newSession([], [], d.prefs, d.prefs.focus);
          try {
            await store.commit(0, { sessions: [first] });
            d.sessions = [first];
            d.revision = 1;
          } catch {
            await reload();
            return;
          }
        }
        if (alive) setData(fromSnapshot(d));
      } catch {
        setError(
          "Learning storage could not be opened. Enable browser storage and reload.",
        );
      }
    }
    void init();
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("fluency-changes");
      channel.current.onmessage = () => {
        void reload().catch(() => setError("Could not refresh learning data."));
      };
    }
    return () => {
      alive = false;
      channel.current?.close();
    };
  }, []);
  const prefs = data?.prefs ?? defaults;
  const stats = useMemo(
    () =>
      new Map(
        facts.map((f) => [
          f.id,
          cached(data?.groups.get(f.id) ?? empty, prefs.calibration),
        ]),
      ),
    [data?.groups, prefs.calibration],
  );
  async function save(change: Change) {
    if (!data) return false;
    if (locked.current) {
      setError("A save is in progress. Please try again.");
      return false;
    }
    locked.current = true;
    try {
      await store.commit(data.revision, change);
      const imported = change.clear && currentSession(change.sessions ?? []);
      if (imported) invalid.current.add(imported.token);
      const rows = change.attempts ?? [],
        groups = change.clear ? groupRows(rows) : new Map(data.groups);
      if (!change.clear)
        for (const a of rows)
          groups.set(a.questionId, [...(groups.get(a.questionId) ?? []), a]);
      const sessions = new Map(
        (change.clear ? [] : data.sessions).map((s) => [s.id, s]),
      );
      for (const s of change.sessions ?? []) sessions.set(s.id, s);
      setData({
        revision: data.revision + 1,
        attempts: change.clear
          ? rows
          : rows.length
            ? [...data.attempts, ...rows]
            : data.attempts,
        sessions: [...sessions.values()],
        groups: change.clear || rows.length ? groups : data.groups,
        prefs: change.prefs ?? data.prefs,
      });
      setError("");
      channel.current?.postMessage(true);
      return true;
    } catch (e) {
      setError(
        e instanceof DOMException || e instanceof Error
          ? e.message
          : "Unable to save learning data.",
      );
      await reload().catch(() => {});
      return false;
    } finally {
      locked.current = false;
    }
  }
  const session = currentSession(data?.sessions ?? []);
  async function start(target: string | null = prefs.focus) {
    if (!data) return false;
    const s = newSession(
      data.attempts,
      data.sessions,
      prefs,
      target,
      Math.random,
      stats,
    );
    const sessions: Session[] = session
      ? [
          {
            ...session,
            status: "abandoned",
            end: Math.max(
              session.start,
              Date.now(),
              data.attempts.at(-1)?.at ?? 0,
            ),
          },
          s,
        ]
      : [s];
    return save({ sessions });
  }
  async function answer(value: number, ms: number | null) {
    if (!session || !data || session.status !== "active") return null;
    const f = byId.get(session.qid)!;
    const at = Math.max(
      Date.now(),
      session.start,
      data.attempts.at(-1)?.at ?? 0,
    );
    const a: Attempt = {
      id: session.token,
      sessionId: session.id,
      module: "multiplication",
      questionId: f.id,
      a: f.a,
      b: f.b,
      expected: f.answer,
      submitted: value,
      correct: multiplicationModule.grade(f, value),
      ms: invalid.current.has(session.token) ? null : ms,
      at,
      category: session.category,
      scoring: 1,
      scheduler: 1,
    };
    const updated = new Map(stats);
    updated.set(
      f.id,
      cached([...(data.groups.get(f.id) ?? []), a], prefs.calibration),
    );
    const next = nextSession(
      session,
      [...data.attempts.slice(-20), a],
      updated,
      at,
    );
    return (await save({ attempts: [a], sessions: [next] })) ? a : null;
  }
  async function settings(p: Prefs) {
    const update =
      session && session.count === 0 && session.limit !== p.length
        ? [{ ...session, limit: p.length }]
        : [];
    return save({ prefs: p, sessions: update });
  }
  return {
    data,
    prefs,
    stats,
    session,
    error,
    setError,
    start,
    answer,
    settings,
    save,
    interrupt: (s: Session | undefined) => {
      if (s) invalid.current.add(s.token);
    },
  };
}
export type Learning = ReturnType<typeof useLearning>;
