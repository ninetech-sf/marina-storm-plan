import { expect, it } from "vitest";
import { showDone, type CrewPlan } from "./crew";
import { mergeAnswer, showAnswer, type OwnerPlanData } from "./ownerPlan";

it.each([
  ["keeps a waiting signature when a task changes", { response: "stay", done: [], signedName: "Ana" }, { response: "stay", done: ["fenders"] }, "Ana"],
  ["drops it when the decision changes", { response: "stay", done: [], signedName: "Ana" }, { response: "leave", done: [] }, undefined],
  ["takes the new one", { response: "stay", done: [], signedName: "Ana" }, { response: "stay", done: [], signedName: "Ana Rivera" }, "Ana Rivera"],
] as const)("%s", (_, waiting, next, name) => {
  const merged = mergeAnswer({ ...waiting, done: [...waiting.done] }, { ...next, done: [...next.done] });
  expect(merged.signedName).toBe(name);
  expect(merged.done).toEqual(next.done);
});

const plan = {
  response: "stay", done: ["fenders"], signed_name: "Ana", status: "ready", tasks: ["fenders"], task_options: { stay: ["fenders"], leave: ["fuel_ready"] },
} as OwnerPlanData;

it("never shows the boat as ready before the marina has the answer", () => {
  expect(showAnswer(plan, { response: "stay", done: ["fenders"], signedName: "Ana" }).status).toBe("in_progress");
  expect(showAnswer(plan, undefined)).toBe(plan);
});

it("a new decision asks for a new signature and brings its own tasks", () => {
  expect(showAnswer(plan, { response: "leave", done: [] })).toMatchObject({ signed_name: null, tasks: ["fuel_ready"] });
});

it("keeps saying that the marina answered until the owner signs or decides again", () => {
  const recorded = { ...plan, recorded_by_marina: true };
  const after = (answer: Parameters<typeof showAnswer>[1]) => showAnswer(recorded, answer).recorded_by_marina;
  expect(after({ response: "stay", done: [] })).toBe(true);
  expect(after({ response: "stay", done: [], signedName: "Ana" })).toBe(false);
  expect(after({ response: "leave", done: [] })).toBe(false);
});

it("shows a move marked here as done, and keeps the time the marina already has", () => {
  const crew = { moves: [{ id: "1", status: "approved", done_at: null }, { id: "2", status: "done", done_at: "T1" }] } as CrewPlan;
  expect(showDone(crew, [{ move: "1", at: "T2" }, { move: "2", at: "T3" }]).moves.map((m) => [m.status, m.done_at])).toEqual([["done", "T2"], ["done", "T1"]]);
});
