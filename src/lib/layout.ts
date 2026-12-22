import type { SlipRow } from "./board";
import type { Exposure } from "./relocation";

export type Dock = { slips: number; length_ft: number; beam_ft: number; depth_ft: number; exposure: Exposure };
export const MAX_DOCKS = 6;
export const MAX_SLIPS = 24;

/** The same drawing create_marina stores: lettered in order, most protected dock nearest to land, slips on both sides. */
export function layoutDocks(docks: Dock[]): SlipRow[] {
  const byShelter = docks.map((d, i) => ({ d, i })).sort((a, b) => a.d.exposure - b.d.exposure || a.i - b.i);
  return docks.flatMap((dock, i) => {
    const place = byShelter.findIndex((x) => x.i === i);
    const perSide = Math.ceil(dock.slips / 2);
    return Array.from({ length: dock.slips }, (_, n) => ({
      id: `${i}-${n}`, code: `${String.fromCharCode(65 + i)}${n + 1}`,
      length_ft: dock.length_ft, beam_ft: dock.beam_ft, depth_ft: dock.depth_ft, exposure: dock.exposure,
      map_x: 100 + place * 310 + (n >= perSide ? 96 : 0), map_y: 120 + (n % perSide) * 90, map_width: 80, map_height: 70,
    }));
  });
}

/** Room for the docks, never smaller than the three-dock picture. */
export function mapSize(slips: SlipRow[]) {
  return {
    width: Math.max(1000, ...slips.map((s) => s.map_x + s.map_width + 104)),
    height: Math.max(540, ...slips.map((s) => s.map_y + s.map_height + 80)),
  };
}
