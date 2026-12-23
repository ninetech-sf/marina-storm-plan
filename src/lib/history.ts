import type { MoveRow } from "./board";

export type PastStorm = {
  id: string; name: string; arrives_at: string; activated_at: string; closed_at: string | null;
  boats: number; answered: number; ready: number; departed: number; photos: number; answer_minutes: number | null;
  moves: { id: string; boat: string; from: string; to: string; status: MoveRow["status"]; decided_by: string | null; decided_at: string | null; done_at: string | null; done_by: string | null }[];
};

/** Safe means ready in its slip or gone before the storm. Only finished storms count for the rate and the time. */
export function stormTotals(storms: PastStorm[]) {
  const finished = storms.filter((s) => s.closed_at);
  const boats = finished.reduce((n, s) => n + s.boats, 0);
  const safe = finished.reduce((n, s) => n + s.ready + s.departed, 0);
  const times = finished.flatMap((s) => s.answer_minutes ?? []).sort((a, b) => a - b);
  return {
    safeRate: boats ? Math.round((100 * safe) / boats) : null,
    moved: storms.flatMap((s) => s.moves).filter((m) => m.status === "done").length,
    answerMinutes: times.length ? times[Math.floor((times.length - 1) / 2)] : null,
  };
}
