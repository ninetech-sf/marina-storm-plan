import type { BoatState } from "@/lib/board";

type Look = { hull: string; slip: string; code: string; dashed?: boolean };

/** Each status differs in shape too: solid hull, outlined hull, dashed hull. */
export const LOOK: Record<BoatState | "calm", Look> = {
  ready: { hull: "fill-side stroke-side", slip: "fill-paper/30 stroke-focus/45", code: "fill-paper stroke-side" },
  in_progress: { hull: "fill-paper stroke-wait", slip: "fill-wait-50 stroke-wait", code: "fill-ink stroke-paper" },
  no_response: { hull: "fill-none stroke-alert", slip: "fill-alert-50 stroke-alert", code: "fill-ink stroke-alert-50", dashed: true },
  departed: { hull: "fill-none stroke-muted", slip: "fill-mist stroke-muted", code: "fill-muted stroke-mist", dashed: true },
  calm: { hull: "fill-side/70 stroke-side/70", slip: "fill-paper/30 stroke-focus/45", code: "fill-paper stroke-side" },
};

/** Seen from above, bow to the right, centred on 0,0. */
export function Boat({ state, length, beam }: { state: BoatState | "calm"; length: number; beam: number }) {
  const { hull, dashed } = LOOK[state];
  const [l, b] = [length / 2, beam / 2];
  return (
    <path className={hull} strokeWidth="2.5" strokeLinejoin="round" strokeDasharray={dashed ? "6 4" : undefined}
        d={`M${-l} ${-b * 0.86}C${-l * 0.2} ${-b * 1.12} ${l * 0.45} ${-b} ${l} 0C${l * 0.45} ${b} ${-l * 0.2} ${b * 1.12} ${-l} ${b * 0.86}Q${-l * 1.08} 0 ${-l} ${-b * 0.86}Z`} />
  );
}
