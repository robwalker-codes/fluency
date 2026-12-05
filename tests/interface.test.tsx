// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  within,
  act,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { Practice } from "../src/ui/Practice";
import { Settings } from "../src/ui/Settings";
import { Progress } from "../src/ui/Progress";
import {
  groupRows,
  profiles,
  facts,
  type Attempt,
} from "../src/domain/learning";
import { defaults, newSession } from "../src/services/model";
import { type Learning } from "../src/services/useLearning";
import { App } from "../src/App";
import type { Pwa } from "../src/pwa/usePwa";
import { attempt } from "./fixtures";
import { encode } from "../src/data/backup";
import "fake-indexeddb/auto";
beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function model(rows: Attempt[] = []) {
  const s = {
    ...newSession([], [], defaults, null),
    start: Date.UTC(2024, 0, 1),
    qid: "7x8",
    id: "s",
    count: rows.length,
  };
  const d = {
    attempts: rows,
    sessions: [s],
    prefs: defaults,
    revision: 1,
    groups: groupRows(rows),
  };
  return {
    data: d,
    prefs: defaults,
    stats: profiles(rows),
    session: s,
    error: "",
    setError: vi.fn(),
    start: vi.fn(async () => true),
    settings: vi.fn(async () => true),
    answer: vi.fn(async (n: number, ms: number | null) => ({
      ...attempt(0, n === 56, ms),
      submitted: n,
    })),
    save: vi.fn(async () => true),
    interrupt: vi.fn(),
  } satisfies Learning;
}
const pwa: Pwa = {
  persistent: false,
  offline: true,
  waiting: null,
  persist: vi.fn(async () => {}),
  update: vi.fn(),
};
const button = (s: string) => screen.getByRole("button", { name: s });
it("handles keypad, invalid input, correct feedback, timed progression and double submission", async () => {
  vi.useFakeTimers();
  const l = model(),
    progress = vi.fn();
  render(<Practice l={l} progress={progress} finish={vi.fn()} />);
  const input = screen.getByLabelText("Your answer") as HTMLInputElement;
  fireEvent.click(button("0"));
  fireEvent.click(button("Backspace"));
  fireEvent.change(input, { target: { value: "1x" } });
  expect(input.value).toBe("");
  fireEvent.submit(input.closest("form")!);
  expect(l.answer).not.toHaveBeenCalled();
  fireEvent.click(button("5"));
  fireEvent.click(button("6"));
  await act(async () => {
    fireEvent.click(button("Submit answer"));
    fireEvent.submit(input.closest("form")!);
  });
  expect(l.answer).toHaveBeenCalledTimes(1);
  expect(l.answer.mock.calls[0][0]).toBe(56);
  expect(screen.getByText("Correct", { exact: true })).toBeTruthy();
  act(() => vi.advanceTimersByTime(901));
  expect(input.value).toBe("");
  fireEvent.click(button("Explore progress"));
  expect(progress).toHaveBeenCalled();
});
it("marks interruptions invalid, presents the correction and exposes pause and finish", async () => {
  const l = model();
  render(<Practice l={l} progress={vi.fn()} finish={vi.fn()} />);
  fireEvent.blur(window);
  const field = screen.getByLabelText("Your answer");
  fireEvent.change(field, { target: { value: "55" } });
  fireEvent.click(button("Submit answer"));
  await screen.findByText(/Correct answer 56/);
  expect(l.answer).toHaveBeenCalledWith(55, null);
  cleanup();
  const paused = { ...l, session: { ...l.session, status: "paused" as const } };
  render(<Practice l={paused} progress={vi.fn()} finish={vi.fn()} />);
  fireEvent.click(button("Resume practice"));
  fireEvent.click(button("Finish session here"));
  expect(l.save).toHaveBeenCalledTimes(2);
});
it("displays finished session and empty workspace with start actions", () => {
  const l = model([attempt(0, false), attempt(1)]);
  l.data.sessions[0].status = "finished";
  const props = {
    l: { ...l, session: undefined },
    progress: vi.fn(),
    finish: vi.fn(),
  };
  const v = render(<Practice {...props} />);
  expect(screen.getByText("Session complete")).toBeTruthy();
  fireEvent.click(button("Start session"));
  fireEvent.click(button("View progress"));
  expect(l.start).toHaveBeenCalled();
  expect(props.finish).toHaveBeenCalled();
  v.rerender(
    <Practice
      {...props}
      l={{ ...l, session: undefined, data: { ...l.data, sessions: [] } }}
    />,
  );
  expect(screen.getByText("Ready to practise?")).toBeTruthy();
});
it("renders 144 facts, opens empty detail and offers targeted practice", () => {
  const l = model(),
    train = vi.fn();
  render(<Progress l={l} train={train} />);
  expect(document.querySelectorAll(".matrix td button")).toHaveLength(144);
  fireEvent.click(button("7 times 8, Not assessed, —"));
  expect(screen.getByText("No attempts yet.")).toBeTruthy();
  fireEvent.click(button("Practise this fact"));
  expect(train).toHaveBeenCalledWith("7x8");
  fireEvent.click(button("All progress"));
  fireEvent.click(button("Times tables"));
  fireEvent.click(button("Practise table 12"));
  expect(train).toHaveBeenCalledWith("12");
  fireEvent.click(button("History"));
  expect(screen.getAllByText("Available after practice.")).toHaveLength(6);
});
it("reports mastered profiles, periods, historical evidence, paged attempts and slow or inaccurate facts", () => {
  const days = [0, 1, 4, 11, 25, 55, 115, 175, 235, 295],
    rows = facts.flatMap((q) =>
      days.map((day, i) => ({
        ...attempt(i, true, 1000, day),
        id: q.id + "-" + i,
        a: q.a,
        b: q.b,
        questionId: q.id,
        expected: q.answer,
        submitted: q.answer,
      })),
    );
  const l = model(rows);
  const v = render(<Progress l={l} train={vi.fn()} />);
  expect(document.querySelectorAll(".matrix td .band-6")).toHaveLength(144);
  fireEvent.click(button("7 times 8, Mastered, 10.0"));
  expect(screen.getByText(/across at least 30 days/)).toBeTruthy();
  fireEvent.click(button("All progress"));
  fireEvent.click(button("History"));
  fireEvent.change(screen.getByLabelText("Historical period"), {
    target: { value: "0" },
  });
  expect(screen.getAllByRole("img")).toHaveLength(6);
  fireEvent.click(button("Times tables"));
  expect(screen.getAllByRole("row")).toHaveLength(13);
  v.unmount();
  const slow = model(
    Array.from({ length: 40 }, (_, i) => attempt(i, true, 9000)),
  );
  const g = render(<Progress l={slow} train={vi.fn()} />);
  fireEvent.click(
    document.querySelectorAll<HTMLButtonElement>(".matrix td button")[79],
  );
  expect(screen.getByText(/Faster uninterrupted/)).toBeTruthy();
  fireEvent.click(button("Show earlier attempts"));
  expect(document.querySelectorAll("tbody tr")).toHaveLength(40);
  const poor = model([attempt(0, false)]);
  g.rerender(<Progress l={poor} train={vi.fn()} />);
  expect(screen.getByText(/Recent errors/)).toBeTruthy();
});
it("previews backups and requires confirmation, supports merge and settings", async () => {
  const l = model([attempt(0)]);
  const change = (name: string, value: string) =>
    fireEvent.change(screen.getByLabelText(name, { exact: false }), {
      target: { value },
    });
  render(<Settings l={l} pwa={pwa} />);
  change("Appearance", "dark");
  change("Timing calibration", "2");
  change("Session length", "0");
  fireEvent.click(screen.getByLabelText("Audio feedback"));
  fireEvent.click(screen.getByLabelText("Haptic feedback"));
  expect(l.settings).toHaveBeenCalledTimes(5);
  fireEvent.click(button("Request persistent storage"));
  expect(pwa.persist).toHaveBeenCalled();
  const file = screen.getByLabelText("Backup file");
  const upload = (value: string) =>
    fireEvent.change(file, {
      target: { files: [{ size: value.length, text: async () => value }] },
    });
  upload("x");
  await screen.findByText(/Invalid JSON/);
  upload(encode(l.data, Date.now()));
  await screen.findByText("Backup preview");
  fireEvent.click(button("Replace data"));
  expect(l.save).not.toHaveBeenCalled();
  fireEvent.click(button("Cancel"));
  fireEvent.click(button("Merge records"));
  await screen.findByText(/Backup restored/);
  expect(l.save).toHaveBeenCalledTimes(1);
  upload(encode(l.data, Date.now()));
  await screen.findByText("Backup preview");
  fireEvent.click(button("Replace data"));
  fireEvent.click(button("Confirm replace"));
  await waitFor(() => expect(screen.queryByText("Backup preview")).toBeNull());
  fireEvent.click(button("Reset learning data"));
  fireEvent.click(button("Confirm reset"));
  await screen.findByText("Learning data reset.");
  expect(l.save).toHaveBeenCalledWith(
    expect.objectContaining({ clear: true, attempts: [], sessions: [] }),
  );
});
it("opens the real application, persists an attempt and starts an interleaved focused session", async () => {
  render(<App />);
  await screen.findByLabelText("Your answer");
  const nav = within(screen.getByRole("navigation"));
  fireEvent.change(screen.getByLabelText("Your answer"), {
    target: { value: "999" },
  });
  fireEvent.click(button("Submit answer"));
  await screen.findByText(/999 · Correct answer/);
  fireEvent.click(nav.getByRole("button", { name: "Settings" }));
  fireEvent.change(screen.getByLabelText("Appearance"), {
    target: { value: "dark" },
  });
  await waitFor(() =>
    expect(document.documentElement.dataset.theme).toBe("dark"),
  );
  fireEvent.click(nav.getByRole("button", { name: "Progress" }));
  fireEvent.click(button("Times tables"));
  fireEvent.click(button("Practise table 3"));
  fireEvent.click(button("Cancel"));
  fireEvent.click(button("Practise table 3"));
  fireEvent.click(button("Start focused session"));
  await screen.findByText("Focused practice");
  fireEvent.click(button("Pause session"));
  await screen.findByText("Session paused");
  fireEvent.click(button("Finish session here"));
  await screen.findByText("Session complete");
  fireEvent.click(button("Start session"));
  await screen.findByLabelText("Your answer");
  cleanup();
  render(<App />);
  await screen.findByLabelText("Your answer");
  expect(document.documentElement.dataset.theme).toBe("dark");
});

it("can abandon a paused session while preserving its completed attempt records", () => {
  const l = model([attempt(1)]);
  render(
    <Practice
      l={{ ...l, session: { ...l.session, status: "paused" } }}
      progress={vi.fn()}
      finish={vi.fn()}
    />,
  );
  fireEvent.click(button("Abandon session"));
  expect(l.save).toHaveBeenCalledWith({
    sessions: [expect.objectContaining({ status: "abandoned", count: 1 })],
  });
});
