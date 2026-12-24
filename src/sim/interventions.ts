import { cellIndex, GRID_SIZE } from "./ward";
import type { City, Intervention, InterventionKind } from "./types";

export const BUDGET = 5_00_00_000; // ₹5 Cr

/** Sending a crew to clear one choked drain during the storm. */
export const CREW_COST = 10_00_000;

export const INTERVENTION_INFO: Record<
  InterventionKind,
  { label: string; short: string; cost: number; target: "tile" | "node" | "edge"; stat: string; green: boolean }
> = {
  pavement: {
    label: "Permeable Pavement",
    short: "Paving",
    cost: 35_00_000,
    target: "tile",
    stat: "runoff C 0.40",
    green: true,
  },
  bioswale: {
    label: "Bioswale / Rain Garden",
    short: "Rain garden",
    cost: 50_00_000,
    target: "tile",
    stat: "soaks up runoff",
    green: true,
  },
  tank: {
    label: "Underground Detention Tank",
    short: "Tank",
    cost: 1_20_00_000,
    target: "node",
    stat: "holds 50 lakh L",
    green: false,
  },
  culvert: {
    label: "Upgraded Box Culvert",
    short: "Culvert",
    cost: 90_00_000,
    target: "edge",
    stat: "2× pipe flow",
    green: false,
  },
};

export const TANK_VOLUME = 5_000;
/** A surface work covers (2r+1)² cells: 100 m square. */
export const PATCH_RADIUS = 2;

/** Cell indices covered by the patch centred on `centre`. */
export function patchCells(city: City, centre: number): number[] {
  const { x, z } = city.cells[centre];
  const out: number[] = [];
  for (let dz = -PATCH_RADIUS; dz <= PATCH_RADIUS; dz++) {
    for (let dx = -PATCH_RADIUS; dx <= PATCH_RADIUS; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
      out.push(cellIndex(nx, nz));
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
    if (patch.some((c) => city.cells[c].surface === "rail")) {
      return { ok: false, reason: "Can't dig up the railway." };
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
