/** Rules of "Beat the Monsoon": storms, build sites, mid-storm silt and the score. */
import { BUDGET, INTERVENTION_INFO } from "./interventions";
import type { Intervention, InterventionKind } from "./types";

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
  short: string;
  /** Peak rainfall, mm/hr. */
  peak: number;
  events: SiltEvent[];
}

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  "ward-a": {
    id: "ward-a",
    name: "Ward A: 65 mm/hr Cloudburst",
    short: "Ward A · 65 mm/hr",
    peak: 65,
    events: [
      { at: 22, nodeId: "M05" },
      { at: 40, nodeId: "M07" },
    ],
  },
  "ward-b": {
    id: "ward-b",
    name: "Ward B: 95 mm/hr 100-Yr Storm",
    short: "Ward B · 95 mm/hr",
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
export const TILE_SITES = ["3715", "4265", "1725", "3154", "2363", "2293", "4217", "4126", "2850", "5306", "4512", "3708"];
export const NODE_SITES = ["M03", "M04", "M05", "M06", "M07", "M11", "M16"];
export const EDGE_SITES = ["M03-M04", "M04-M05", "M05-M06", "M11-M04", "M07-M08", "M08-M09"];

export function sitesFor(kind: InterventionKind): string[] {
  const target = INTERVENTION_INFO[kind].target;
  return target === "tile" ? TILE_SITES : target === "node" ? NODE_SITES : EDGE_SITES;
}

export type Grade = "S" | "A" | "B" | "C" | "F";

export interface Result {
  /** Peak flood water with ₹0 spent and with the player's plan, m³. */
  baselineVolume: number;
  volume: number;
  baselineDamage: number;
  damage: number;
  /** Works plus crews, ₹. */
  spent: number;
}

export interface Score {
  grade: Grade;
  points: number;
  reductionPct: number;
  prevented: number;
  /** ₹ of damage prevented per ₹ spent, this storm. */
  efficiency: number;
  ecoPoints: number;
}

export function greenShare(works: Intervention[]): number {
  const total = works.reduce((sum, w) => sum + w.cost, 0);
  const green = works.filter((w) => INTERVENTION_INFO[w.kind].green).reduce((sum, w) => sum + w.cost, 0);
  return total > 0 ? green / total : 0;
}

/** Up to 60 points for flood cut, 25 for value for money, 15 for sponge-city works. */
export function score(result: Result, works: Intervention[]): Score {
  const reduction = Math.max(0, 1 - result.volume / Math.max(1, result.baselineVolume));
  const prevented = Math.max(0, result.baselineDamage - result.damage);
  const efficiency = result.spent > 0 ? prevented / Math.min(result.spent, BUDGET) : 0;
  const share = greenShare(works);
  // Thrift and greenery only count in full once the plan actually protects the street.
  const protection = Math.min(1, reduction / 0.5);
  const ecoPoints = Math.round(15 * Math.min(1, share / 0.35) * protection);
  const points = Math.round(
    60 * Math.min(1, reduction / 0.65) + 25 * Math.min(1, efficiency / 0.35) * protection + ecoPoints,
  );
  const grade: Grade = points >= 85 ? "S" : points >= 70 ? "A" : points >= 55 ? "B" : points >= 40 ? "C" : "F";
  return { grade, points, reductionPct: Math.round(100 * reduction), prevented, efficiency, ecoPoints };
}
