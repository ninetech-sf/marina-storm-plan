export type CrewMove = {
  id: string; boat: string; from: string; to: string; length_ft: number; beam_ft: number; draft_ft: number;
  status: "approved" | "done"; done_at: string | null;
};
export type CrewPlan = { marina_name: string; timezone: string; storm_name: string | null; arrives_at: string | null; moves: CrewMove[] };
export type DoneOp = { move: string; at: string; by?: string };

/** The plan with the moves this phone has marked, sent or not. */
export function showDone(plan: CrewPlan, ops: DoneOp[]): CrewPlan {
  const at = new Map(ops.map((o) => [o.move, o.at]));
  return { ...plan, moves: plan.moves.map((m) => (m.status === "approved" && at.has(m.id) ? { ...m, status: "done", done_at: at.get(m.id)! } : m)) };
}
