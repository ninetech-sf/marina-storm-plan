import { useEffect, useState, useSyncExternalStore } from "react";
import { createOutbox } from "./outbox";

const RETRY_MS = 15_000;

/** An outbox tied to the page: it tries again when the signal or the person comes back. */
export function useOutbox<P, Op>({ poll, ...options }: Omit<Parameters<typeof createOutbox<P, Op>>[0], "storage"> & {
  /** Also ask for news on a timer, not only while changes are waiting. */
  poll?: boolean;
}) {
  const [box] = useState(() => createOutbox<P, Op>({ ...options, storage: () => localStorage }));
  const state = useSyncExternalStore(box.subscribe, box.get, box.get);
  useEffect(() => {
    const sync = () => void box.sync();
    const visible = () => { if (document.visibilityState === "visible") sync(); };
    void box.start();
    void keepPage().catch(() => {});
    const timer = setInterval(() => { if (poll || box.get().ops.length) visible(); }, RETRY_MS);
    addEventListener("online", sync);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [box, poll]);
  return { ...state, add: box.add };
}

/** Saves this page and its files, so the link opens again without signal. */
async function keepPage() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js");
  const files = performance.getEntriesByType("resource").map((e) => e.name).filter((url) => url.startsWith(`${location.origin}/_next/static/`));
  const cache = await caches.open("holdfast-1");
  await cache.addAll([location.pathname, ...new Set(files)]);
}
