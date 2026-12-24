/** Runs the Engineer's Note off the main thread. */
import { advise } from "./notes";
import { loadCity } from "./ward";
import type { ScenarioId } from "./game";
import type { Intervention } from "./types";

export interface AdviceRequest {
  scenarioId: ScenarioId;
  works: Intervention[];
  budget: number;
}

self.onmessage = (event: MessageEvent<AdviceRequest>) => {
  const { scenarioId, works, budget } = event.data;
  self.postMessage(advise(loadCity(), scenarioId, works, budget));
};
