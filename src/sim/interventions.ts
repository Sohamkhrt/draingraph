import { cellIndex, GRID_SIZE } from "./ward";
import type { City, Intervention, InterventionKind } from "./types";

export const BUDGET = 130_00_00_000; // ₹130 Cr, what BMC spent on the Hindmata tanks and pumps

export const INTERVENTION_INFO: Record<
  InterventionKind,
  { label: string; cost: number; target: "tile" | "node" | "edge"; blurb: string }
> = {
  pavement: {
    label: "Permeable Pavement",
    cost: 80_00_000,
    target: "tile",
    blurb: "3×3 tiles. Cuts runoff C to 0.40 and lets ponded water soak in.",
  },
  bioswale: {
    label: "Bioswale / Rain Garden",
    cost: 1_00_00_000,
    target: "tile",
    blurb: "3×3 tiles. C drops to 0.20, plus soil storage that soaks up local runoff.",
  },
  tank: {
    label: "Detention Tank",
    cost: 35_00_00_000,
    target: "node",
    blurb: "1 crore litre vault at a manhole. Swallows surcharge and nearby ponding.",
  },
  culvert: {
    label: "Box Culvert Upgrade",
    cost: 13_00_00_000,
    target: "edge",
    blurb: "Doubles one pipe run. Widening upstream pipes can send water to the low spot faster.",
  },
  lifeline: {
    label: "Raised Lifeline Road",
    cost: 20_00_00_000,
    target: "node",
    blurb: "Lifts 180 m of road above the flood so ambulances can pass. Doesn't drain water.",
  },
};

/** Cells either way: neighbouring sections on Dr Ambedkar Road just meet. */
const LIFELINE_RADIUS = 4;

const carriageways = new WeakMap<City, Set<number>>();
/** Every cell a street runs through, including those mostly covered by something else. */
function streetCells(city: City): Set<number> {
  let set = carriageways.get(city);
  if (!set) carriageways.set(city, (set = new Set(city.streets.flatMap((s) => s.cells))));
  return set;
}

/** Road cells lifted by a raised road at `nodeId`: about 180 m of carriageway. */
export function lifelineCells(city: City, nodeId: string): number[] {
  const node = city.nodes.find((n) => n.id === nodeId);
  if (!node) return [];
  const streets = streetCells(city);
  const out: number[] = [];
  for (let z = node.z - LIFELINE_RADIUS; z <= node.z + LIFELINE_RADIUS; z++) {
    for (let x = node.x - LIFELINE_RADIUS; x <= node.x + LIFELINE_RADIUS; x++) {
      if (x < 0 || z < 0 || x >= GRID_SIZE || z >= GRID_SIZE) continue;
      const i = cellIndex(x, z);
      if (streets.has(i)) out.push(i);
    }
  }
  return out;
}

export const TANK_VOLUME = 10_000;

/** Cell indices covered by a 3×3 patch centred on `centre`. */
export function patchCells(city: City, centre: number): number[] {
  const { x, z } = city.cells[centre];
  const out: number[] = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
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
