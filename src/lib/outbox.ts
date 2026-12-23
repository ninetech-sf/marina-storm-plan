import { errorCode } from "./backend";

/** Codes the database raises. Anything else means the change never got there, so it is worth sending again. */
const isRefusal = (code?: string): code is string => /^[A-Z][A-Z_]+$/.test(code ?? "");
const TIMEOUT_MS = 15_000;

export type Snapshot<P, Op> = {
  plan: P;
  /** Changes made here that the marina has not received yet. */
  ops: Op[];
  status: "idle" | "sending" | "waiting" | "saved";
  offline: boolean;
  /** False when this browser lets us keep nothing, so waiting changes die with the page. */
  stored: boolean;
  refused: { code: string; op?: Op } | null;
};

/** Keeps changes on the phone and sends them in order, so nothing is lost when the signal drops. */
export function createOutbox<P, Op>({ key, initial, load, send, storage }: {
  key: string; initial: P; load: () => Promise<P>; send: (op: Op) => Promise<P>; storage: () => Pick<Storage, "getItem" | "setItem">;
}) {
  let now: Snapshot<P, Op> = { plan: initial, ops: [], status: "idle", offline: false, stored: true, refused: null };
  let started = false;
  let busy = false;
  /** The last plan this phone saw. Newer than a page opened without signal, older than one just loaded. */
  let kept: P | undefined;
  const listeners = new Set<() => void>();

  function set(part: Partial<Snapshot<P, Op>>) {
    now = { ...now, ...part };
    try {
      storage().setItem(key, JSON.stringify({ plan: kept ?? now.plan, ops: now.ops }));
      now.stored = true;
    } catch {
      now.stored = false;
    }
    listeners.forEach((l) => l());
  }

  async function sendAll() {
    let sent = false;
    while (now.ops.length) {
      const op = now.ops[0];
      const rest = () => now.ops.filter((o) => o !== op);
      set({ status: "sending" });
      try {
        const plan = await inTime(send(op));
        kept = undefined;
        sent = true;
        set({ plan, ops: rest(), offline: false });
      } catch (e) {
        const code = errorCode(e);
        if (!isRefusal(code)) throw e;
        sent = false;
        set({ ops: rest(), refused: { code, op } });
      }
    }
    return sent;
  }

  async function sync() {
    if (busy) return;
    busy = true;
    let reached = true;
    do {
      try {
        const sent = await sendAll();
        if (!sent) {
          const plan = await inTime(load());
          kept = undefined;
          set({ plan, offline: false });
        }
        set({ status: sent || now.status === "saved" ? "saved" : "idle" });
      } catch (e) {
        const code = errorCode(e);
        if (isRefusal(code)) set({ refused: { code }, status: "idle" });
        else {
          reached = false;
          set({ plan: kept ?? now.plan, offline: true, status: now.ops.length ? "waiting" : "idle" });
        }
      }
    } while (reached && now.ops.length);
    busy = false;
  }

  return {
    get: () => now,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start() {
      if (!started) {
        started = true;
        try {
          const saved = JSON.parse(storage().getItem(key) ?? "null") as { plan: P; ops: Op[] } | null;
          if (saved) {
            kept = saved.plan;
            set({ ops: saved.ops });
          }
        } catch { /* nothing readable was kept */ }
      }
      return sync();
    },
    sync,
    /** `change` gets the waiting changes and returns the new list. */
    add(change: (ops: Op[]) => Op[]) {
      set({ ops: change(now.ops), refused: null, status: now.offline ? "waiting" : "sending" });
      return sync();
    },
  };
}

function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("offline")), TIMEOUT_MS); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
