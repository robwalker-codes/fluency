import { exportFile } from "../services/exportFile";
import { useState, useRef } from "react";
import {
  Download,
  Upload,
  Database,
  Settings2,
  HardDrive,
  Trash2,
} from "lucide-react";
import { decode, combine, encode, maxBytes, type Backup } from "../data/backup";
import { type Prefs } from "../services/model";
import type { Learning } from "../services/useLearning";
import type { Pwa } from "../pwa/usePwa";
import { Heading, Metrics, date } from "./shared";
export function Settings({ l, pwa }: { l: Learning; pwa: Pwa }) {
  const { data: d, prefs: p } = l;
  const [backup, setBackup] = useState<Backup | null>(null),
    [confirm, setConfirm] = useState<"replace" | "reset" | null>(null),
    [msg, setMsg] = useState(""),
    file = useRef<HTMLInputElement>(null);
  if (!d) return null;
  async function output() {
    try {
      const at = Date.now(),
        newPrefs = { ...p, backupAt: at, backupCount: d!.attempts.length };
      await exportFile(encode({ ...d!, prefs: newPrefs }, at), at);
      await l.settings(newPrefs);
      setMsg("Backup prepared. Keep the file somewhere you can recover it.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Export failed.");
    }
  }
  async function load(f: File | undefined) {
    setBackup(null);
    setConfirm(null);
    setMsg("");
    if (!f) return;
    try {
      if (f.size > maxBytes) throw Error("Backup exceeds 100 MiB.");
      setBackup(decode(await f.text()));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Invalid backup.");
    } finally {
      if (file.current) file.current.value = "";
    }
  }
  async function restore(mode: "reset" | "merge" | "replace") {
    try {
      const values =
        mode === "reset"
          ? {
              attempts: [],
              sessions: [],
              prefs: { ...p, backupAt: null, backupCount: 0 },
            }
          : mode === "merge"
            ? combine(d!, backup!)
            : backup!;
      if (
        await l.save({
          clear: true,
          attempts: [...values.attempts].sort(
            (a, b) => a.at - b.at || a.id.localeCompare(b.id, "en"),
          ),
          sessions: values.sessions,
          prefs: values.prefs,
        })
      ) {
        setMsg(
          mode === "reset"
            ? "Learning data reset."
            : "Backup restored. " +
                values.attempts.length +
                " attempts available.",
        );
        setConfirm(null);
        setBackup(null);
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Restore failed.");
    }
  }
  function choice<K extends keyof Prefs>(
    key: K,
    title: string,
    options: [Prefs[K], string][],
    note?: string,
  ) {
    return (
      <label className="setting-row">
        <span>
          <b>{title}</b>
          {note && <small>{note}</small>}
        </span>
        <select
          value={String(p[key] ?? "")}
          onChange={(e) => {
            const opt = options.find(
              ([v]) => String(v ?? "") === e.target.value,
            );
            if (opt) void l.settings({ ...p, [key]: opt[0] });
          }}
        >
          {options.map(([v, label]) => (
            <option key={String(v)} value={String(v ?? "")}>
              {label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <Heading
        eyebrow="Learning workspace"
        title="Settings"
        subtitle="Personalise practice and manage your local learning data."
      />
      <div className="settings-grid">
        <section className="panel wide">
          <header>
            <span className="icon-tile">
              <Settings2 />
            </span>
            <h2>Practice preferences</h2>
          </header>
          {choice(
            "length",
            "Session length",
            [
              [10, "10 questions"],
              [20, "20 questions"],
              [30, "30 questions"],
              [0, "Unlimited"],
            ],
            "Applies to new sessions and unanswered sessions.",
          )}
          {choice("theme", "Appearance", [
            ["system", "System"],
            ["light", "Light"],
            ["dark", "Dark"],
          ])}
          {choice("feedback", "Feedback duration", [
            [600, "Short"],
            [900, "Standard"],
            [1600, "Extended"],
          ])}
          {choice(
            "calibration",
            "Timing calibration",
            [
              [1, "Standard"],
              [1.5, "1.5× allowance"],
              [2, "2× allowance"],
            ],
            "Scales recall thresholds in all reports.",
          )}
          {choice(
            "focus",
            "Practice focus",
            [
              [null, "Adaptive mix"],
              ...Array.from(
                { length: 12 },
                (_, i) =>
                  [String(i + 1), i + 1 + " times table"] as [string, string],
              ),
            ],
            "Applies when starting a new session.",
          )}
          {(["audio", "haptic"] as const).map((k) => (
            <label key={k} className="setting-row">
              <b>{k === "audio" ? "Audio feedback" : "Haptic feedback"}</b>
              <input
                type="checkbox"
                role="switch"
                checked={p[k]}
                onChange={(e) =>
                  void l.settings({ ...p, [k]: e.target.checked })
                }
              />
            </label>
          ))}
        </section>
        <section className="panel wide">
          <header>
            <span className="icon-tile">
              <Database />
            </span>
            <h2>Learning data</h2>
          </header>
          <Metrics
            items={[
              ["Stored attempts", d.attempts.length],
              [
                "Approximate record size",
                Math.round(
                  new Blob([JSON.stringify([d.attempts, d.sessions])]).size /
                    1024,
                ) + " KB",
              ],
              ["First practice", date(d.attempts[0]?.at ?? null)],
              ["Latest practice", date(d.attempts.at(-1)?.at ?? null)],
              ["Last backup prepared", date(p.backupAt)],
            ]}
          />
          <p>
            Records stay on this device. Browsers can clear local storage. Keep
            external backups to recover progress or move it to another device.
          </p>
          {d.attempts.length - p.backupCount >= 50 && (
            <p className="notice">
              You have at least 50 new answers since your last backup.
            </p>
          )}
          <div className="actions">
            <button className="primary" onClick={() => void output()}>
              <Download /> Export backup
            </button>
            <button className="outline" onClick={() => file.current?.click()}>
              <Upload /> Import backup
            </button>
            <input
              hidden
              aria-label="Backup file"
              type="file"
              ref={file}
              accept=".json,application/json"
              onChange={(e) => void load(e.target.files?.[0])}
            />
          </div>
          {backup && (
            <div className="notice">
              <h3>Backup preview</h3>
              <p>
                {date(Date.parse(backup.exportedAt))} · {backup.attempts.length}{" "}
                attempts · {backup.sessions.length} sessions ·{" "}
                {d.attempts.length} local attempts
              </p>
              <div className="actions">
                <button onClick={() => void restore("merge")}>
                  Merge records
                </button>
                <button onClick={() => setConfirm("replace")}>
                  Replace data
                </button>
                <button
                  onClick={() => {
                    setBackup(null);
                    setConfirm(null);
                  }}
                >
                  Cancel import
                </button>
              </div>
            </div>
          )}
          <button
            className="textbtn danger"
            onClick={() => setConfirm("reset")}
          >
            <Trash2 />
            Reset learning data
          </button>
          {confirm && (
            <div className="notice" role="alert">
              <h3>
                {confirm === "reset"
                  ? "Reset all learning data?"
                  : "Replace local learning data?"}
              </h3>
              <p>
                This removes the current records from this device. You can
                export a copy first.
              </p>
              <div className="actions">
                <button onClick={() => void output()}>Export first</button>
                <button onClick={() => setConfirm(null)}>Cancel</button>
                <button
                  className="danger"
                  onClick={() => void restore(confirm)}
                >
                  Confirm {confirm}
                </button>
              </div>
            </div>
          )}
          <p role="status">{msg}</p>
        </section>
      </div>
      <section className="panel wide">
        <header>
          <span className="icon-tile">
            <HardDrive />
          </span>
          <h2>Application & storage</h2>
        </header>
        <Metrics
          items={[
            ["Application", "Fluency 1.0.0"],
            ["Data schema", "1"],
            ["Scoring / scheduling", "1 / 1"],
            ["Offline access", pwa.offline ? "Ready" : "Cache pending"],
            [
              "Storage persistence",
              pwa.persistent === null
                ? "Unavailable"
                : pwa.persistent
                  ? "Granted"
                  : "Best effort",
            ],
          ]}
        />
        <div className="actions">
          {pwa.persistent === false && (
            <button
              className="outline"
              onClick={() =>
                void pwa
                  .persist()
                  .catch(() => setMsg("Persistent storage is unavailable."))
              }
            >
              Request persistent storage
            </button>
          )}
          {pwa.waiting && (
            <button
              className="outline"
              disabled={l.session?.status === "active"}
              onClick={pwa.update}
            >
              Apply update{" "}
              {l.session?.status === "active" ? "after pausing" : ""}
            </button>
          )}
        </div>
        <h3>Install Fluency</h3>
        <p>
          On iPhone or iPad, open Safari’s Share menu and choose Add to Home
          Screen. On Android and supported desktop browsers, choose Install app
          or Add to Home Screen in the browser menu. Open once online and wait
          for “Offline ready” before disconnecting.
        </p>
      </section>
    </>
  );
}
