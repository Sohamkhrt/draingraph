import { cellIndex, GRID_SIZE } from "./ward";
import type { City, Intervention, InterventionKind } from "./types";

/** The player spends coins; one coin is ₹50 lakh. */
export const COIN = 50_00_000;
export const BUDGET = 10 * COIN; // ₹5 Cr

export const INTERVENTION_INFO: Record<
  InterventionKind,
  { label: string; does: string; coins: number; cost: number; target: "tile" | "node" | "edge" }
> = {
  bioswale: { label: "Rain garden", does: "soaks rain up", coins: 1, cost: COIN, target: "tile" },
  culvert: { label: "Bigger pipe", does: "carries it away", coins: 2, cost: 2 * COIN, target: "edge" },
  tank: { label: "Tank", does: "stores it below", coins: 3, cost: 3 * COIN, target: "node" },
};

export const TANK_VOLUME = 5_000;
/** A rain garden covers (2r+1)² cells: 100 m square. */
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
    const overlaps = list.some(
      (i) =>
        INTERVENTION_INFO[i.kind].target === "tile" &&
        patchCells(city, Number(i.target)).some((c) => patch.includes(c)),
    );
    if (overlaps) return { ok: false, reason: "There's already a garden here." };
  }
  if (spent(list) + info.cost > BUDGET) {
    return { ok: false, reason: "Not enough coins. Tap something you built to take it back." };
  }
  return { ok: true, list: [...list, { kind, target, cost: info.cost }] };
}
