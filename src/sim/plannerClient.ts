import type { DispatchPlan } from "./optimizer";
import type { BudgetPlan } from "./recommender";
import type { Blockages, Intervention } from "./types";

export interface PlannerRequest {
  kind: "desilt" | "budget";
  interventions: Intervention[];
  blockages: Blockages;
  rain: number;
}

export type PlannerMessage =
  | { type: "progress"; value: number }
  | { type: "desilt"; plan: DispatchPlan }
  | { type: "budget"; plan: BudgetPlan };

/** Starts a planner job. Call the returned function to abandon it. */
export function startPlanner(
  request: PlannerRequest,
  onMessage: (message: PlannerMessage) => void,
  onError: () => void,
): () => void {
  const worker = new Worker(new URL("./planner.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<PlannerMessage>) => {
    if (data.type !== "progress") worker.terminate();
    onMessage(data);
  };
  worker.onerror = () => {
    worker.terminate();
    onError();
  };
  worker.postMessage(request);
  return () => worker.terminate();
}
