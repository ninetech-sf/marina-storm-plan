import { expect, it } from "vitest";
import { stormTotals, type PastStorm } from "./history";

const storm = (over: Partial<PastStorm>): PastStorm => ({
  id: "s", name: "S", arrives_at: "", activated_at: "", closed_at: "2026-09-01", boats: 10, answered: 9, ready: 6, departed: 2, photos: 0, answer_minutes: 30, moves: [], ...over,
});
const move = (status: PastStorm["moves"][number]["status"]) => ({ id: status, boat: "", from: "", to: "", status, decided_by: null, decided_at: null, done_at: null, done_by: null });

it("adds up finished storms and leaves the active one out of the safe rate", () => {
  const storms = [storm({ closed_at: null, ready: 0, departed: 0, answer_minutes: 40 }), storm({ moves: [move("done"), move("rejected")] }), storm({ boats: 30, ready: 30, departed: 0, answer_minutes: 90 })];
  expect(stormTotals(storms)).toEqual({ safeRate: 95, moved: 1, answerMinutes: 30 });
});

it("has no rates without storms", () => expect(stormTotals([])).toEqual({ safeRate: null, moved: 0, answerMinutes: null }));
