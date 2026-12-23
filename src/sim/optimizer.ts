/** Greedy desilting optimizer: which choked drains should crews clear first? */
import { buildModel, createState, FIXED_DT, floodedVolume, step } from "./hydrology";
import type { Blockages, City, Intervention } from "./types";

export const FORECAST_SECONDS = 3600;

export interface DispatchItem {
  nodeId: string;
  name: string;
  blockage: number;
  /** Flooded volume avoided if only this drain is cleared, m³. */
  volumeSaved: number;
  crewCost: number; // ₹
  crewHours: number;
}

export interface DispatchPlan {
  items: DispatchItem[];
  rainMmHr: number;
  baselineVolume: number;
  /** Flooded volume with all listed drains cleared, m³. */
  clearedVolume: number;
  reductionPct: number;
}

export function crewEstimate(blockage: number): { crewCost: number; crewHours: number } {
  return {
    crewCost: Math.round((25_000 + blockage * 1_20_000) / 500) * 500,
    crewHours: Math.round((2 + blockage * 6) * 10) / 10,
  };
}

/** Peak-of-storm flooded volume for a design storm starting on dry streets. */
export function forecastVolume(
  city: City,
  interventions: Intervention[],
  blockages: Blockages,
  rainMmHr: number,
): number {
  const model = buildModel(city, interventions, blockages);
  const state = createState(city);
  for (let t = 0; t < FORECAST_SECONDS; t += FIXED_DT) step(model, state, rainMmHr);
  return floodedVolume(model, state);
}

/**
 * Yields progress (0..1) between forecast runs so a UI can stay responsive,
 * and returns the ranked plan.
 */
export function* planDesilting(
  city: City,
  interventions: Intervention[],
  blockages: Blockages,
  rainMmHr: number,
  limit = 5,
): Generator<number, DispatchPlan, void> {
  const blocked = city.nodes.filter((node) => (blockages[node.id] ?? 0) > 0);
  const runs = blocked.length + 2;
  let done = 0;
  const forecast = (b: Blockages) => forecastVolume(city, interventions, b, rainMmHr);

  const baselineVolume = forecast(blockages);
  yield ++done / runs;

  const ranked: DispatchItem[] = [];
  for (const node of blocked) {
    const volume = forecast({ ...blockages, [node.id]: 0 });
    ranked.push({
      nodeId: node.id,
      name: node.name,
      blockage: blockages[node.id],
      volumeSaved: Math.max(0, baselineVolume - volume),
      ...crewEstimate(blockages[node.id]),
    });
    yield ++done / runs;
  }
  // Biggest saving first; ties go to the cheaper job.
  ranked.sort((a, b) => b.volumeSaved - a.volumeSaved || a.crewCost - b.crewCost);
  const items = ranked.slice(0, limit);

  const cleared = { ...blockages };
  for (const item of items) cleared[item.nodeId] = 0;
  const clearedVolume = items.length ? forecast(cleared) : baselineVolume;
  yield 1;

  return {
    items,
    rainMmHr,
    baselineVolume,
    clearedVolume,
    reductionPct:
      baselineVolume > 0
        ? Math.max(0, (100 * (baselineVolume - clearedVolume)) / baselineVolume)
        : 0,
  };
}

export function runPlan(...args: Parameters<typeof planDesilting>): DispatchPlan {
  const job = planDesilting(...args);
  for (;;) {
    const next = job.next();
    if (next.done) return next.value;
  }
}
