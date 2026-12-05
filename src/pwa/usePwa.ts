import { useEffect, useState } from "react";
export function usePwa() {
  const [offline, setOffline] = useState(false),
    [waiting, setWaiting] = useState<ServiceWorker | null>(null),
    [persistent, setPersistent] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage
      ?.persisted?.()
      .then(setPersistent)
      .catch(() => {});
    if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
    let activating = false;
    const changed = () => {
      if (activating) location.reload();
      else setOffline(true);
    };
    navigator.serviceWorker.addEventListener("controllerchange", changed);
    navigator.serviceWorker
      .register("./sw.js")
      .then((r) => {
        if (r.waiting) setWaiting(r.waiting);
        r.onupdatefound = () => {
          const w = r.installing;
          if (w)
            w.onstatechange = () => {
              if (w.state === "installed" && navigator.serviceWorker.controller)
                setWaiting(w);
            };
        };
        navigator.serviceWorker.ready.then(() => setOffline(true));
      })
      .catch(() => setOffline(false));
    const activate = () => {
      activating = true;
    };
    window.addEventListener("fluency-update", activate);
    return () => {
      window.removeEventListener("fluency-update", activate);
      navigator.serviceWorker.removeEventListener("controllerchange", changed);
    };
  }, []);
  return {
    offline,
    waiting,
    persistent,
    persist: async () => {
      if (navigator.storage?.persist)
        setPersistent(await navigator.storage.persist());
    },
    update: () => {
      window.dispatchEvent(new Event("fluency-update"));
      waiting?.postMessage("activate");
    },
  };
}
export type Pwa = ReturnType<typeof usePwa>;
