"use client";

import { useCallback, useEffect, useState } from "react";
import { backend, call, errorCode, inDemo } from "./backend";
import type { MarinaPlan } from "./marinaPlan";
import { boardBoats, type BoardBoat, type BoatRow, type MoveRow, type PlanRow, type SlipRow } from "./board";

export type Storm = { id: string; name: string; arrives_at: string };
export type Board = {
  marina: { id: string; name: string; timezone: string; owner_id: string | null; crew_token: string | null };
  slips: SlipRow[];
  boats: BoardBoat[];
  moves: MoveRow[];
  storm: Storm | null;
  plan: MarinaPlan | null;
  loadedAt: number;
};
const REFRESH_MS = 15_000;

type Result = { data: unknown; error: { message: string } | null; status: number };
async function rows<T>(query: PromiseLike<Result>): Promise<T[]> {
  const { data, error, status } = await query;
  if (error) throw new Error(status === 0 ? "offline" : error.message);
  return data as T[];
}

/** The plan is heavy and never changes, so one visit reads it once. */
const plans = new Map<string, Promise<MarinaPlan | null>>();
function planOf(marina: string) {
  const known = plans.get(marina) ?? call<MarinaPlan | null>("get_marina_plan", { p_marina: marina });
  plans.set(marina, known);
  known.catch(() => plans.delete(marina));
  return known;
}

async function load(): Promise<Board | null> {
  const db = backend();
  const { data } = await db.auth.getSession();
  if (!data.session && !inDemo()) return null;
  const [[marina], slips, boats, [storm]] = await Promise.all([
    rows<Board["marina"]>(db.from("marinas").select("id,name,timezone,owner_id,crew_token").order("owner_id", { nullsFirst: false })),
    rows<SlipRow>(db.from("slips").select("*")).then((s) => s.sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }))),
    rows<BoatRow>(db.from("boats").select("*").order("name")),
    rows<Storm>(db.from("storms").select("id,name,arrives_at").eq("status", "active")),
  ]);
  if (!marina) return null;
  const [boatPlans, moves] = storm
    ? await Promise.all([
        rows<PlanRow>(db.from("boat_plans").select("*").eq("storm_id", storm.id)),
        rows<MoveRow>(db.from("boat_moves").select("*").eq("storm_id", storm.id).order("created_at")),
      ])
    : [[], []];
  return { marina, slips, boats: boardBoats(slips, boats, boatPlans), moves, plan: marina.owner_id ? await planOf(marina.id) : null, storm: storm ?? null, loadedAt: Date.now() };
}

/** undefined while loading, null without a session. Refreshes only while the tab is visible. */
export function useBoard() {
  const [board, setBoard] = useState<Board | null>();
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      setBoard(await load());
      setError(undefined);
    } catch (e) {
      setError(errorCode(e) ?? "fallback");
    }
  }, []);

  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void refresh(); };
    const first = setTimeout(tick);
    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);

  return { board, error, refresh };
}
