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
 * Proposes one move per boat into a safer slip that is empty right now.
 * Most exposed boats choose first, then the largest, because they have the fewest options.
 */
export function planRelocation(slips: Slip[], boats: Boat[]): { moves: Move[]; unplaced: Unplaced[] } {
  const slipById = new Map(slips.map((s) => [s.id, s]));
  const taken = new Set(boats.flatMap((b) => b.slipId ?? []));
  const queue = boats
    .flatMap((boat) => {
      const from = boat.slipId ? slipById.get(boat.slipId) : undefined;
      return from && !boat.leaving && from.exposure > 1 ? [{ boat, from }] : [];
    })
    .sort(
      (a, b) =>
        b.from.exposure - a.from.exposure ||
        b.boat.lengthFt - a.boat.lengthFt ||
        a.boat.id.localeCompare(b.boat.id),
    );

  const moves: Move[] = [];
  const unplaced: Unplaced[] = [];
  for (const { boat, from } of queue) {
    const safer = slips.filter((s) => s.exposure < from.exposure && fits(boat, s));
    const [best] = safer
      .filter((s) => !taken.has(s.id))
      .sort((a, b) => a.exposure - b.exposure || spareFt(boat, a) - spareFt(boat, b) || a.id.localeCompare(b.id));
    if (best) {
      taken.add(best.id);
      moves.push({ boatId: boat.id, fromSlipId: from.id, toSlipId: best.id });
    } else if (from.exposure === 3) {
      unplaced.push({ boatId: boat.id, reason: safer.length ? "none_left" : "no_fit" });
    }
  }
  return { moves, unplaced };
}
