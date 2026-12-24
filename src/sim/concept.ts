/** The proposal: hold the rain on every block, keep two tanks in reserve, drain what is left. */
import { cellIndex, GRID_SIZE } from "./ward";
import type { City, Intervention } from "./types";

/** Rain each sponge block can hold before any runs off, mm. */
export const SPONGE_MM = 50;

/** BMC's holding tanks as of 2021, m³: Pramod Mahajan park at Dadar and St Xavier's Ground. */
export const TANK_M3: Record<string, number> = { M03: 16_200, M06: 28_600 };

/** A block is 5 × 5 cells: 100 m square. */
export function blockCells(centre: number): number[] {
  const x = centre % GRID_SIZE;
  const z = Math.floor(centre / GRID_SIZE);
  const out: number[] = [];
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) out.push(cellIndex(x + dx, z + dz));
  }
  return out;
}

/** Centres of every block that isn't railway, nearest Hindmata first. */
export function blocks(city: City): number[] {
  const low = city.nodes.find((n) => n.id === "M05")!;
  const out: { centre: number; far: number }[] = [];
  for (let z = 2; z < GRID_SIZE; z += 5) {
    for (let x = 2; x < GRID_SIZE; x += 5) {
      const centre = cellIndex(x, z);
      if (blockCells(centre).some((c) => city.cells[c].surface === "rail")) continue;
      out.push({ centre, far: Math.hypot(x - low.x, z - low.z) });
    }
  }
  return out.sort((a, b) => a.far - b.far).map((b) => b.centre);
}

/** The order the blocks would be built in. `share` is the part of the ward done, 0..1. */
export const PHASES = [
  { name: "Pilot", when: "Year 1", share: 0.1, cost: "₹3–12 crore", what: "Clean the drains, add water sensors, build 1 block in 10 around Hindmata and measure what it holds." },
  { name: "Half the blocks", when: "Years 2–3", share: 0.5, cost: "₹16–60 crore", what: "Start with public land: footpaths, parking, grounds and gardens." },
  { name: "Every block", when: "Years 4–6", share: 1, cost: "₹30–120 crore", what: "Housing societies and private plots join, through building rules and grants." },
] as const;

/**
 * Street area more than ankle deep, hectares, after a one hour storm with that peak (mm/hr),
 * and after each phase. The tests check these against the simulation.
 */
export const RESULTS = {
  65: { old: 1.68, today: 0.56, new: 0, phases: [0.56, 0.08, 0] },
  95: { old: 3.32, today: 1.2, new: 0.08, phases: [1.16, 0.44, 0.08] },
  190: { old: 7.6, today: 6.76, new: 4.76, phases: [6.48, 5.48, 4.76] },
} as const;

/** The biggest peak, mm/hr, at which the finished proposal leaves no street ankle deep. */
export const HOLDS_UP_TO = 70;

const tanks: Intervention[] = Object.keys(TANK_M3).map((target) => ({ kind: "tank", target }));

/** Pipes and the two tanks: what is there now. */
export const TODAY = tanks;

export function proposal(city: City, share = 1): Intervention[] {
  const all = blocks(city);
  return [
    ...tanks,
    ...all.slice(0, Math.round(all.length * share)).map((c): Intervention => ({ kind: "sponge", target: String(c) })),
  ];
}

export const STORMS = [
  { peak: 65, name: "Heavy rain" },
  { peak: 95, name: "Severe rain" },
  { peak: 190, name: "Like July 2005" },
] as const;

/** One second on screen is two minutes of storm. */
export const STORM_SECONDS = 3600;

/** Rain at `seconds` into a one hour storm: builds to the peak, holds, then eases. */
export function rainAt(peak: number, seconds: number): number {
  const minutes = seconds / 60;
  if (minutes >= 60) return 0;
  const build = Math.min(1, 0.25 + (0.75 * minutes) / 22);
  const ease = minutes > 50 ? 1 - (minutes - 50) / 20 : 1;
  return peak * build * ease;
}

