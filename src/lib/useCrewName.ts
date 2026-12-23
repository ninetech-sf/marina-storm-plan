import { useSyncExternalStore } from "react";

const KEY = "holdfast-crew-name";
/** Also kept here, for a browser that stores nothing. */
let current: string | null = null;
const listeners = new Set<() => void>();

function read() {
  if (current === null) {
    try { current = localStorage.getItem(KEY) ?? ""; } catch { current = ""; }
  }
  return current;
}

function save(name: string) {
  current = name.trim();
  try { localStorage.setItem(KEY, current); } catch { /* it lasts as long as the page */ }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

/** Who holds this phone. Undefined until the page is running in the browser. */
export const useCrewName = () => [useSyncExternalStore<string | undefined>(subscribe, read, () => undefined), save] as const;
