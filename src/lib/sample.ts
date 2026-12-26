import { boardBoats, type BoatRow, type MoveRow, type PlanStatus } from "./board";
import { layoutDocks } from "./layout";

/** The still picture on the landing page. It follows the same layout as the demo marina. */
const slips = layoutDocks(([1, 2, 3] as const).map((exposure) => (
  { slips: 8, length_ft: exposure === 3 ? 65 : 45, beam_ft: 15, depth_ft: 9, exposure }
))).map((s) => ({ ...s, id: s.code }));
const berths: [string, number, PlanStatus][] = [
  ["A1", 34, "ready"], ["A3", 38, "ready"], ["A6", 42, "in_progress"], ["A8", 30, "ready"], ["B1", 40, "ready"],
  ["B2", 36, "in_progress"], ["B4", 44, "ready"], ["B5", 33, "ready"], ["B7", 28, "no_response"], ["C1", 62, "in_progress"],
  ["C2", 44, "no_response"], ["C4", 42, "ready"], ["C6", 40, "in_progress"], ["C8", 44, "no_response"],
];
const boats: BoatRow[] = berths.map(([slip_id, length_ft]) => ({
  id: slip_id, name: slip_id, slip_id, length_ft, beam_ft: length_ft / 3, draft_ft: 5, owner_name: "", owner_phone: null, owner_lang: "en",
}));
const plans = berths.map(([boat_id, , status]) => ({
  id: boat_id, boat_id, token: "", response: null, done: [], signed_name: null, recorded_by: null, departed_at: null, status,
}));
const move = (from: string, to: string): MoveRow => ({ id: from, boat_id: from, from_slip_id: from, to_slip_id: to, status: "approved" });

export const sample = { slips, boats: boardBoats(slips, boats, plans), moves: [move("C2", "A5"), move("C8", "A7")] };
