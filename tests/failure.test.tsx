// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { it, expect, vi, afterEach } from "vitest";
import { renderHook, act, waitFor, cleanup } from "@testing-library/react";
import { Store } from "../src/data/store";
import { useLearning } from "../src/services/useLearning";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("reports a failed answer write, retains the question and recovers exactly once", async () => {
  const { result } = renderHook(() => useLearning());
  await waitFor(() => expect(result.current.session).toBeDefined());
  const token = result.current.session!.token;
  vi.spyOn(Store.prototype, "commit").mockRejectedValueOnce(
    new DOMException("Storage quota exceeded", "QuotaExceededError"),
  );
  await act(async () => {
    expect(await result.current.answer(0, 1000)).toBeNull();
  });
  expect(result.current.error).toMatch(/quota/i);
  expect(result.current.session!.token).toBe(token);
  expect(result.current.data!.attempts).toHaveLength(0);
  await act(async () => {
    await result.current.answer(0, 1500);
  });
  expect(result.current.data!.attempts).toHaveLength(1);
  expect(result.current.session!.count).toBe(1);
  expect(result.current.error).toBe("");
});
it("recovers after a current session is restored and excludes interrupted timing", async () => {
  const { result } = renderHook(() => useLearning());
  await waitFor(() => expect(result.current.data).toBeTruthy());
  const d = result.current.data!,
    s = result.current.session!;
  await act(async () => {
    await result.current.save({
      clear: true,
      sessions: [s],
      attempts: d.attempts,
      prefs: d.prefs,
    });
  });
  await act(async () => {
    await result.current.answer(0, 20);
  });
  expect(result.current.data!.attempts.at(-1)!.ms).toBeNull();
});
it("surfaces database startup failure", async () => {
  vi.spyOn(Store.prototype, "read").mockRejectedValue(new Error("Unavailable"));
  const { result } = renderHook(() => useLearning());
  await waitFor(() =>
    expect(result.current.error).toMatch(/storage could not be opened/),
  );
  expect(result.current.data).toBeNull();
});
