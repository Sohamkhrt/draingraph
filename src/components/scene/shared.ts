import { GRID_SIZE } from "@/sim/cityGenerator";
import type { City } from "@/sim/types";

export type ViewMode = "standard" | "network" | "zoning";

export type Pick =
  | { type: "cell"; index: number }
  | { type: "node"; id: string }
  | { type: "edge"; id: string };

export const HALF = (GRID_SIZE - 1) / 2;
export const Y_SCALE = 0.55;
/** Water depth is exaggerated so 15 cm is visible from the air. */
export const WATER_SCALE = 2.2;

export const worldX = (x: number) => x - HALF;
export const worldZ = (z: number) => z - HALF;

export function cellFromPoint(px: number, pz: number): number {
  const clamp = (v: number) => Math.min(GRID_SIZE - 1, Math.max(0, Math.round(v + HALF)));
  return clamp(pz) * GRID_SIZE + clamp(px);
}

export function groundY(city: City, x: number, z: number): number {
  return city.cells[z * GRID_SIZE + x].terrainHeight * Y_SCALE;
}

/** For each (size+1)² grid corner, the indices of the up-to-four cells touching it. */
export function cornerCells(): number[][] {
  const out: number[][] = [];
  for (let z = 0; z <= GRID_SIZE; z++) {
    for (let x = 0; x <= GRID_SIZE; x++) {
      const cells: number[] = [];
      for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const cx = x + dx;
        const cz = z + dz;
        if (cx >= 0 && cz >= 0 && cx < GRID_SIZE && cz < GRID_SIZE) {
          cells.push(cz * GRID_SIZE + cx);
        }
      }
      out.push(cells);
    }
  }
  return out;
}

/**
 * Corner ids of the two triangles of a cell, wound to face +y. Meshes are
 * non-indexed so each cell can carry a flat colour.
 */
export function cellCorners(x: number, z: number): [number, number, number][] {
  const a: [number, number, number] = [x, z, z * (GRID_SIZE + 1) + x];
  const b: [number, number, number] = [x, z + 1, (z + 1) * (GRID_SIZE + 1) + x];
  const c: [number, number, number] = [x + 1, z, z * (GRID_SIZE + 1) + x + 1];
  const d: [number, number, number] = [x + 1, z + 1, (z + 1) * (GRID_SIZE + 1) + x + 1];
  return [a, b, c, c, b, d];
}

export const loadColour = (load: number, blocked: number) =>
  load >= 0.95 || blocked >= 0.6 ? "#ff4d4f" : load >= 0.6 || blocked >= 0.25 ? "#ffc53d" : "#3ddc84";
