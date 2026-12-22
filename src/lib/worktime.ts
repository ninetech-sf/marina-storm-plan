/** Nobody should still be on the docks when the wind arrives, and forecasts can be off by hours. */
export const MARGIN_HOURS = 12;

/** How long the open moves take and the latest moment to start them. */
export function workTime({ moves, crews, minutesPerMove, arrivesAt, now }: {
  moves: number; crews: number; minutesPerMove: number; arrivesAt: string; now: number;
}) {
  const minutes = Math.ceil(moves / crews) * minutesPerMove;
  const startBy = Date.parse(arrivesAt) - MARGIN_HOURS * 3_600_000 - minutes * 60_000;
  return { minutes, startBy, late: now > startBy };
}
