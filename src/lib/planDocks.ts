import type { SlipRow } from "./board";
import type { Dock } from "./layout";

/** A dock drawn on the marina's own plan. The plan is 1000 units wide. Left and right as seen walking from start to end. */
export type Line = { x1: number; y1: number; x2: number; y2: number; sides: "both" | "left" | "right" };
export const PLAN_DOCKS = 12;
export const PLAN_SLIPS = 40;
/** Half the width of the walkway between both rows. */
const WALKWAY = 4;

/** Shares the line between the slips. Their shape follows their real length and beam, so it matches a plan drawn to scale. */
export function slipsAlong({ x1, y1, x2, y2, sides }: Line, dock: Dock, index: number): SlipRow[] {
  const long = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
  const [ux, uy] = [(x2 - x1) / long, (y2 - y1) / long];
  const perSide = sides === "both" ? Math.ceil(dock.slips / 2) : dock.slips;
  const map_height = long / perSide;
  const map_width = map_height * (dock.length_ft / dock.beam_ft);
  return Array.from({ length: dock.slips }, (_, n) => {
    const side = sides === "right" || (sides === "both" && n < perSide) ? 1 : -1;
    const along = ((n % perSide) + 0.5) * map_height;
    const [nx, ny] = [-uy * side, ux * side];
    const out = WALKWAY + map_width / 2;
    return {
      id: `${index}-${n}`, code: `${String.fromCharCode(65 + index)}${n + 1}`,
      length_ft: dock.length_ft, beam_ft: dock.beam_ft, depth_ft: dock.depth_ft, exposure: dock.exposure,
      map_x: x1 + ux * along + nx * out - map_width / 2, map_y: y1 + uy * along + ny * out - map_height / 2,
      map_width, map_height, map_rotation: (Math.atan2(ny, nx) * 180) / Math.PI,
    };
  });
}

/** How many slips a new two-sided dock holds if they are as wide as on the last one. */
export function sameScale(line: Line, last: Dock & { line: Line }): number {
  const pitch = slipsAlong(last.line, last, 0)[0].map_height;
  const perSide = Math.round(Math.hypot(line.x2 - line.x1, line.y2 - line.y1) / pitch);
  return Math.min(PLAN_SLIPS, Math.max(1, perSide) * 2);
}
