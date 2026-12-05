// @vitest-environment jsdom
import { it, vi, expect, afterEach } from "vitest";
import { renderHook, act, waitFor, cleanup } from "@testing-library/react";
import { usePwa } from "../src/pwa/usePwa";
import { exportFile } from "../src/services/exportFile";
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it("observes persistence, initial offline readiness and waiting updates", async () => {
  vi.stubEnv("PROD", true);
  const worker = {
    postMessage: vi.fn(),
    state: "installing",
    onstatechange: () => {},
  };
  const registration = {
    waiting: null,
    installing: worker,
    onupdatefound: () => {},
  };
  const serviceWorker = Object.assign(new EventTarget(), {
    register: vi.fn(async () => registration),
    ready: Promise.resolve(registration),
    controller: {},
  });
  vi.stubGlobal("navigator", {
    serviceWorker,
    storage: { persisted: async () => false, persist: async () => true },
  });
  const { result } = renderHook(() => usePwa());
  await waitFor(() => expect(result.current.offline).toBe(true));
  expect(result.current.persistent).toBe(false);
  await act(async () => {
    await result.current.persist();
  });
  expect(result.current.persistent).toBe(true);
  act(() => {
    registration.onupdatefound();
    worker.state = "installed";
    worker.onstatechange();
  });
  expect(result.current.waiting).toBe(worker);
  act(() => result.current.update());
  expect(worker.postMessage).toHaveBeenCalledWith("activate");
});
it("handles an already waiting update and an unavailable cache", async () => {
  vi.stubEnv("PROD", true);
  const waiting = { postMessage: vi.fn() };
  const serviceWorker = Object.assign(new EventTarget(), {
    register: vi.fn(async () => ({ waiting })),
    ready: Promise.resolve(),
    controller: {},
  });
  vi.stubGlobal("navigator", {
    serviceWorker,
    storage: { persisted: async () => true },
  });
  const first = renderHook(() => usePwa());
  await waitFor(() => expect(first.result.current.waiting).toBe(waiting));
  act(() => serviceWorker.dispatchEvent(new Event("controllerchange")));
  expect(first.result.current.offline).toBe(true);
  first.unmount();
  serviceWorker.register.mockRejectedValueOnce(Error("Quota"));
  const next = renderHook(() => usePwa());
  await waitFor(() => expect(next.result.current.persistent).toBe(true));
  expect(next.result.current.offline).toBe(false);
});
it("shares a dated JSON file, falls back after unsupported sharing, and respects cancellation", async () => {
  vi.useFakeTimers();
  const share = vi.fn(async (_data: ShareData) => {}),
    canShare = vi.fn(() => true);
  vi.stubGlobal("navigator", { canShare, share });
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  const create = vi.fn(() => "blob:backup"),
    revoke = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
  await exportFile("{}", Date.UTC(2026, 11, 5));
  expect(share.mock.calls[0][0].files![0].name).toBe(
    "fluency-backup-2026-12-05.json",
  );
  expect(click).not.toHaveBeenCalled();
  share.mockRejectedValueOnce(Error("Unsupported"));
  await exportFile("{}", 0);
  expect(click).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(30000);
  expect(revoke).toHaveBeenCalledWith("blob:backup");
  share.mockRejectedValueOnce(new DOMException("Cancelled", "AbortError"));
  await expect(exportFile("{}", 0)).rejects.toThrow("Cancelled");
  canShare.mockReturnValue(false);
  await exportFile("{}", 0);
  expect(click).toHaveBeenCalledTimes(2);
});
