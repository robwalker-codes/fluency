import { useEffect, useState } from "react";
import {
  Activity,
  ChartNoAxesColumnIncreasing,
  Layers2,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { useLearning } from "./services/useLearning";
import { usePwa } from "./pwa/usePwa";
import { Practice } from "./ui/Practice";
import { Progress } from "./ui/Progress";
import { Settings } from "./ui/Settings";
import { Logo } from "./ui/shared";
import "./style.css";
export function App() {
  const l = useLearning(),
    pwa = usePwa(),
    [page, setPage] = useState("Practice"),
    [target, setTarget] = useState<string | null>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = l.prefs.theme;
  }, [l.prefs.theme]);
  function go(p: string) {
    if (page === "Practice") l.interrupt(l.session);
    setPage(p);
    setTarget(null);
    window.scrollTo(0, 0);
  }
  async function train(id: string) {
    if (await l.start(id)) go("Practice");
  }
  return (
    <>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <div className="topbar">
        <div className="bar-inner">
          <a
            className="brand"
            href="#practice"
            onClick={(e) => {
              e.preventDefault();
              go("Practice");
            }}
          >
            <Logo />
            Fluency
          </a>
          <nav aria-label="Main navigation">
            {(
              [
                ["Practice", Activity],
                ["Progress", ChartNoAxesColumnIncreasing],
                ["Settings", Settings2],
              ] as const
            ).map(([p, Icon]) => (
              <button
                key={p}
                aria-current={page === p ? "page" : undefined}
                onClick={() => go(p)}
              >
                <Icon />
                {p}
              </button>
            ))}
          </nav>
          <span className="local-mark">
            <i /> Local workspace
          </span>
        </div>
      </div>
      <main id="main" className="shell">
        {l.error && (
          <div role="alert" className="notice error">
            {l.error}{" "}
            <button
              onClick={() => (l.data ? l.setError("") : location.reload())}
            >
              {l.data ? "Dismiss" : "Reload"}
            </button>
          </div>
        )}
        {!l.data ? (
          <p role="status">Opening your workspace…</p>
        ) : page === "Practice" ? (
          <Practice
            l={l}
            progress={() => go("Progress")}
            finish={() => go("Progress")}
          />
        ) : page === "Progress" ? (
          <>
            {target && (
              <div className="notice">
                <b>Start focused practice?</b>
                <p>
                  Your current session will end. Completed answers are saved.
                </p>
                <div className="actions">
                  <button
                    className="primary"
                    onClick={() => void train(target)}
                  >
                    Start focused session
                  </button>
                  <button onClick={() => setTarget(null)}>Cancel</button>
                </div>
              </div>
            )}
            <Progress
              l={l}
              train={(id) => {
                if (l.session?.count) {
                  setTarget(id);
                  window.scrollTo(0, 0);
                } else void train(id);
              }}
            />
          </>
        ) : (
          <Settings l={l} pwa={pwa} />
        )}
        <footer>
          <span>
            <ShieldCheck /> Private by design <i /> Stored on this device
          </span>
          <span>
            {pwa.offline ? (
              <>
                <span className="status-dot" /> Offline ready
              </>
            ) : (
              <>
                <Layers2 /> Multiplication workspace
              </>
            )}
          </span>
        </footer>
      </main>
    </>
  );
}
