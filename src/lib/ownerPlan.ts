import type { PlanStatus } from "./board";

export type Decision = "stay" | "leave";
export type OwnerPlanData = {
  marina_name: string; timezone: string; storm_name: string; arrives_at: string; storm_status: "active" | "closed";
  boat_name: string; slip_code: string | null; response: Decision | null; status: PlanStatus;
  done: string[]; tasks: string[] | null; task_options: Record<Decision, string[]>;
  signed_name: string | null; recorded_by_marina: boolean; departed_at: string | null;
};
/** The whole answer each time, so only the latest one needs to be sent. */
export type Answer = { response: Decision; done: string[]; signedName?: string };

/** A signature still waiting to be sent stays with the same decision, and is dropped with a new one. */
export function mergeAnswer(waiting: Answer | undefined, next: Answer): Answer {
  const signedName = next.signedName ?? (waiting?.response === next.response ? waiting.signedName : undefined);
  return signedName ? { ...next, signedName } : next;
}

/** What the owner sees while the answer is on its way. Only the marina's reply can say the boat is ready. */
export function showAnswer(plan: OwnerPlanData, answer: Answer | undefined): OwnerPlanData {
  if (!answer) return plan;
  return {
    ...plan, response: answer.response, done: answer.done, tasks: plan.task_options[answer.response], status: "in_progress",
    signed_name: answer.signedName ?? (answer.response === plan.response ? plan.signed_name : null),
    recorded_by_marina: plan.recorded_by_marina && !answer.signedName && answer.response === plan.response,
  };
}
