import type { Lang } from "@/i18n";
import type { Exposure, Boat as PlannerBoat, Slip as PlannerSlip } from "./relocation";

export type SlipRow = {
  id: string; code: string; length_ft: number; beam_ft: number; depth_ft: number; exposure: Exposure;
  map_x: number; map_y: number; map_width: number; map_height: number; map_rotation: number;
};
export type BoatRow = {
  id: string; name: string; length_ft: number; beam_ft: number; draft_ft: number; slip_id: string | null;
  owner_name: string; owner_phone: string | null; owner_lang: Lang;
};
export type PlanStatus = "no_response" | "in_progress" | "ready";
export type PlanRow = {
  id: string; boat_id: string; token: string; response: "stay" | "leave" | null; done: string[];
  signed_name: string | null; recorded_by: string | null; departed_at: string | null; status: PlanStatus;
};
export type MoveRow = {
  id: string; boat_id: string; from_slip_id: string; to_slip_id: string;
  status: "proposed" | "approved" | "rejected" | "cancelled" | "done";
  done_at?: string | null; done_by?: string | null;
};
export type BoatState = PlanStatus | "departed";
export type BoardBoat = BoatRow & { plan?: PlanRow; slip?: SlipRow; state: BoatState };

export function boardBoats(slips: SlipRow[], boats: BoatRow[], plans: PlanRow[]): BoardBoat[] {
  const slipById = new Map(slips.map((s) => [s.id, s]));
  const planByBoat = new Map(plans.map((p) => [p.boat_id, p]));
  return boats.map((boat) => {
    const plan = planByBoat.get(boat.id);
    return {
      ...boat,
      plan,
      slip: boat.slip_id ? slipById.get(boat.slip_id) : undefined,
      state: plan?.departed_at ? "departed" : (plan?.status ?? "no_response"),
    };
  });
}

export function countStates(boats: BoardBoat[]): Record<BoatState, number> {
  const counts = { no_response: 0, in_progress: 0, ready: 0, departed: 0 };
  for (const boat of boats) counts[boat.state]++;
  return counts;
}

/** Who to call first: silent owners, then the most exposed and largest boats. */
export function callOrder(boats: BoardBoat[]): BoardBoat[] {
  const silent = (b: BoardBoat) => Number(b.state === "no_response");
  return boats
    .filter((b) => b.state === "no_response" || b.state === "in_progress")
    .sort(
      (a, b) =>
        silent(b) - silent(a) || (b.slip?.exposure ?? 0) - (a.slip?.exposure ?? 0) || b.length_ft - a.length_ft,
    );
}

/** Approved moves are settled: that boat no longer needs a slip, and its new slip counts as taken. */
export function plannerInput(slips: SlipRow[], boats: BoardBoat[], moves: MoveRow[]): { slips: PlannerSlip[]; boats: PlannerBoat[] } {
  const approved = moves.filter((m) => m.status === "approved");
  const settled = new Set(approved.map((m) => m.boat_id));
  const toPlanner = (b: BoardBoat, slipId: string | null, leaving: boolean): PlannerBoat => ({
    id: b.id, slipId, leaving, lengthFt: b.length_ft, beamFt: b.beam_ft, draftFt: b.draft_ft,
  });
  return {
    slips: slips.map((s) => ({ id: s.id, exposure: s.exposure, lengthFt: s.length_ft, beamFt: s.beam_ft, depthFt: s.depth_ft })),
    boats: boats.flatMap((b) => [
      toPlanner(b, b.slip_id, settled.has(b.id) || b.plan?.response === "leave"),
      ...approved.filter((m) => m.boat_id === b.id).map((m) => toPlanner(b, m.to_slip_id, true)),
    ]),
  };
}

export function timeLeft(arrivesAt: string, now: number): { days: number; hours: number } | null {
  const hours = Math.floor((Date.parse(arrivesAt) - now) / 3_600_000);
  return hours < 0 ? null : { days: Math.floor(hours / 24), hours: hours % 24 };
}

type Size = { length_ft: number; beam_ft: number; draft_ft: number };

/** Slips where a boat of this size fits, with no boat in them and no pending move on the way. */
export function freeSlips(slips: SlipRow[], boats: BoatRow[], moves: MoveRow[], size: Size): SlipRow[] {
  const taken = new Set([
    ...boats.map((b) => b.slip_id),
    ...moves.filter((m) => m.status === "proposed" || m.status === "approved").map((m) => m.to_slip_id),
  ]);
  return slips.filter((s) => !taken.has(s.id) && size.length_ft <= s.length_ft && size.beam_ft <= s.beam_ft && size.draft_ft <= s.depth_ft);
}

/** WhatsApp takes the number as digits only, country code first. */
export const whatsappLink = (phone: string, text: string) =>
  `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
