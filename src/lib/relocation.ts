import { assign } from "./assignment";

/** 1 = protected, 2 = moderate, 3 = exposed to wind and surge. */
export type Exposure = 1 | 2 | 3;

export type Slip = {
  id: string;
  lengthFt: number;
  beamFt: number;
  depthFt: number;
  exposure: Exposure;
};

export type Boat = {
  id: string;
  lengthFt: number;
  beamFt: number;
  draftFt: number;
  slipId: string | null;
  leaving: boolean;
};

export type Move = { boatId: string; fromSlipId: string; toSlipId: string };
export type Unplaced = { boatId: string; reason: "no_fit" | "none_left" };

const fits = (boat: Boat, slip: Slip) =>
  boat.lengthFt <= slip.lengthFt && boat.beamFt <= slip.beamFt && boat.draftFt <= slip.depthFt;

const spareFt = (boat: Boat, slip: Slip) => slip.lengthFt - boat.lengthFt + (slip.beamFt - boat.beamFt);

/**
 * Finds the best set of moves for the whole marina, into slips that are empty right now.
 * Gains the most protection overall, which also moves as many exposed boats as possible, then wastes the least space.
 */
export function planRelocation(slips: Slip[], boats: Boat[]): { moves: Move[]; unplaced: Unplaced[] } {
  const slipById = new Map(slips.map((s) => [s.id, s]));
  const taken = new Set(boats.flatMap((b) => b.slipId ?? []));
  const open = slips.filter((s) => !taken.has(s.id));
  const waiting = boats
    .flatMap((boat) => {
      const from = boat.slipId ? slipById.get(boat.slipId) : undefined;
      return from && !boat.leaving && from.exposure > 1 ? [{ boat, from }] : [];
    })
    .sort((a, b) => b.from.exposure - a.from.exposure || b.boat.lengthFt - a.boat.lengthFt || a.boat.id.localeCompare(b.boat.id));
  if (!waiting.length) return { moves: [], unplaced: [] };

  const usable = (boat: Boat, from: Slip, to: Slip) => to.exposure < from.exposure && fits(boat, to);
  // One level of protection outweighs all the space the whole plan could waste.
  const mostSpare = Math.max(1, ...waiting.flatMap(({ boat }) => open.map((s) => spareFt(boat, s))));
  const perLevel = waiting.length * mostSpare + 1;
  const cost = waiting.map(({ boat, from }) => [
    ...open.map((to) =>
      usable(boat, from, to)
        ? spareFt(boat, to) - perLevel * (from.exposure - to.exposure)
        : 1,
    ),
    // Staying put costs nothing, which always beats a slip it cannot use.
    ...waiting.map(() => 0),
  ]);

  const moves: Move[] = [];
  const unplaced: Unplaced[] = [];
  assign(cost).forEach((column, i) => {
    const { boat, from } = waiting[i];
    const to = open[column];
    if (to) moves.push({ boatId: boat.id, fromSlipId: from.id, toSlipId: to.id });
    else if (from.exposure === 3) {
      unplaced.push({ boatId: boat.id, reason: slips.some((s) => usable(boat, from, s)) ? "none_left" : "no_fit" });
    }
  });
  return { moves, unplaced };
}
