/** Rules of "Beat the Monsoon": storms, build sites, mid-storm silt and the stars. */
import { INTERVENTION_INFO } from "./interventions";
import type { InterventionKind } from "./types";

/** One second on screen is one minute of storm, so a 60 second round is a one hour storm. */
export const STORM_SECONDS = 3600;
export const STORM_GAME_SECONDS = 60;
export const SILT_CHOKE = 0.65;

export type ScenarioId = "ward-a" | "ward-b";

export interface SiltEvent {
  /** Game seconds after the storm starts. */
  at: number;
  nodeId: string;
}

export interface Scenario {
  id: ScenarioId;
  name: string;
  /** Flood cut, %, that earns one, two and three stars. */
  starCuts: [number, number, number];
  /** Peak rainfall, mm/hr. */
  peak: number;
  events: SiltEvent[];
}

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  "ward-a": {
    id: "ward-a",
    name: "Heavy rain",
    starCuts: [30, 48, 60],
    peak: 65,
    events: [
      { at: 22, nodeId: "M05" },
      { at: 40, nodeId: "M07" },
    ],
  },
  "ward-b": {
    id: "ward-b",
    name: "Once-in-100-years rain",
    starCuts: [25, 40, 50],
    peak: 95,
    events: [
      { at: 22, nodeId: "M06" },
      { at: 40, nodeId: "M04" },
    ],
  },
};

/** Rain at `seconds` of storm time: builds to the peak by game second 22, eases off after 50. */
export function rainAt(peak: number, seconds: number): number {
  const s = seconds / 60;
  if (s >= STORM_GAME_SECONDS) return 0;
  const build = Math.min(1, 0.25 + (0.75 * s) / 22);
  const ease = s > 50 ? 1 - (s - 50) / 20 : 1;
  return peak * build * ease;
}

/** Where each kind of work can go. Tile targets are the centre cell of a 100 m site. */
export const TILE_SITES = ["3715", "4265", "3154", "2363", "2293", "4217", "4126", "2850"];
export const NODE_SITES = ["M04", "M05", "M06", "M07"];
export const EDGE_SITES = ["M05-M06", "M07-M08"];

export function sitesFor(kind: InterventionKind): string[] {
  const target = INTERVENTION_INFO[kind].target;
  return target === "tile" ? TILE_SITES : target === "node" ? NODE_SITES : EDGE_SITES;
}

export interface Result {
  /** Peak flood water with nothing built and with the player's plan, m³. */
  baselineVolume: number;
  volume: number;
}

export interface Score {
  /** 0 to 3. */
  stars: number;
  /** How much lower the flood peak was than with nothing built, %. */
  cutPct: number;
}

export function score({ volume, baselineVolume }: Result, scenarioId: ScenarioId): Score {
  const cutPct = Math.max(0, Math.round(100 * (1 - volume / Math.max(1, baselineVolume))));
  return { stars: SCENARIOS[scenarioId].starCuts.filter((cut) => cutPct >= cut).length, cutPct };
}
