import { cellIndex, GRID_SIZE } from "./cityGenerator";
import type { City, Intervention, InterventionKind } from "./types";

export const BUDGET = 5_00_00_000; // ₹5 Cr

export const INTERVENTION_INFO: Record<
  InterventionKind,
  { label: string; cost: number; target: "tile" | "node" | "edge"; blurb: string }
> = {
  pavement: {
    label: "Permeable Pavement",
    cost: 18_00_000,
    target: "tile",
    blurb: "3×3 tiles. Cuts runoff C to 0.40 and lets ponded water soak in.",
  },
  bioswale: {
    label: "Bioswale / Rain Garden",
    cost: 25_00_000,
    target: "tile",
    blurb: "3×3 tiles. C drops to 0.20, plus soil storage that soaks up local runoff.",
  },
  tank: {
    label: "Detention Tank",
    cost: 90_00_000,
    target: "node",
    blurb: "6,000 m³ vault at a manhole. Swallows surcharge and nearby ponding.",
  },
  culvert: {
    label: "Box Culvert Upgrade",
    cost: 60_00_000,
    target: "edge",
    blurb: "Doubles the capacity of one pipe run.",
  },
};

export const TANK_VOLUME = 6000;

/** Cell indices covered by a 3×3 patch centred on `centre`, skipping the river. */
export function patchCells(city: City, centre: number): number[] {
  const { x, z } = city.cells[centre];
  const out: number[] = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
      const i = cellIndex(nx, nz);
      if (city.cells[i].surface !== "river") out.push(i);
    }
  }
  return out;
}

export const spent = (list: Intervention[]) => list.reduce((sum, i) => sum + i.cost, 0);

export type PlacementResult =
  | { ok: true; list: Intervention[] }
  | { ok: false; reason: string };

/** Places a work, or removes (and refunds) the same work already at that target. */
export function toggleIntervention(
  city: City,
  list: Intervention[],
  kind: InterventionKind,
  target: string,
): PlacementResult {
  const existing = list.findIndex((i) => i.kind === kind && i.target === target);
  if (existing >= 0) {
    return { ok: true, list: list.filter((_, i) => i !== existing) };
  }
  const info = INTERVENTION_INFO[kind];
  if (info.target === "tile") {
    const patch = patchCells(city, Number(target));
    if (city.cells[Number(target)].surface === "river" || patch.length === 0) {
      return { ok: false, reason: "Can't build in the river channel." };
    }
    const overlaps = list.some(
      (i) =>
        INTERVENTION_INFO[i.kind].target === "tile" &&
        patchCells(city, Number(i.target)).some((c) => patch.includes(c)),
    );
    if (overlaps) return { ok: false, reason: "Overlaps an existing surface work." };
  }
  if (spent(list) + info.cost > BUDGET) {
    return { ok: false, reason: "Not enough budget left." };
  }
  return { ok: true, list: [...list, { kind, target, cost: info.cost }] };
}
