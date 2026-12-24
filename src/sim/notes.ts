/** The Engineer's Note: replays the storm with one more work to find what would have helped most. */
import { rainAt, sitesFor, STORM_SECONDS, SCENARIOS, SILT_CHOKE, type ScenarioId } from "./game";
import { buildModel, createState, FIXED_DT, floodedVolume, step } from "./hydrology";
import { INTERVENTION_INFO, toggleIntervention } from "./interventions";
import type { Blockages, City, Intervention } from "./types";

export interface Advice {
  work: Intervention;
  place: string;
  /** Further cut in the flood peak, % of the player's own peak. */
  extraPct: number;
}

/** Peak flood with silt events left alone, m³. */
export function peakVolume(city: City, scenarioId: ScenarioId, works: Intervention[]): number {
  const { peak, events } = SCENARIOS[scenarioId];
  let blockages: Blockages = {};
  let model = buildModel(city, works, blockages);
  const state = createState(city);
  let worst = 0;
  while (state.time < STORM_SECONDS) {
    for (const event of events) {
      if (state.time !== event.at * 60) continue;
      blockages = { ...blockages, [event.nodeId]: SILT_CHOKE };
      model = buildModel(city, works, blockages);
    }
    step(model, state, rainAt(peak, state.time), FIXED_DT);
    if (state.time % 60 === 0) worst = Math.max(worst, floodedVolume(model, state));
  }
  return worst;
}

function placeName(city: City, work: Intervention): string {
  const name = (id: string) => city.nodes.find((n) => n.id === id)!.name;
  if (INTERVENTION_INFO[work.kind].target === "node") return `at ${name(work.target)}`;
  if (work.kind === "culvert") {
    const edge = city.edges.find((e) => e.id === work.target)!;
    return `from ${name(edge.from)} to ${name(edge.to)}`;
  }
  const { x, z } = city.cells[Number(work.target)];
  const nearest = [...city.nodes].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  return `near ${nearest.name}`;
}

/**
 * Tries a short list of extra works (one per site kind at a time) and returns the best one
 * that still fits in `budget`, or null when none fits or none helps.
 */
export function advise(city: City, scenarioId: ScenarioId, works: Intervention[], budget: number): Advice | null {
  const candidates: Intervention[] = [];
  for (const kind of ["bioswale", "tank", "culvert"] as const) {
    if (INTERVENTION_INFO[kind].cost > budget) continue;
    let tried = 0;
    for (const target of sitesFor(kind)) {
      const placed = toggleIntervention(city, works, kind, target);
      if (!placed.ok || placed.list.length <= works.length) continue;
      candidates.push(placed.list[placed.list.length - 1]);
      if (++tried === 3) break;
    }
  }
  if (!candidates.length) return null;
  const now = peakVolume(city, scenarioId, works);
  let best: Advice | null = null;
  for (const work of candidates) {
    const extraPct = Math.round(100 * (1 - peakVolume(city, scenarioId, [...works, work]) / Math.max(1, now)));
    if (extraPct > (best?.extraPct ?? 0)) best = { work, place: placeName(city, work), extraPct };
  }
  return best;
}
