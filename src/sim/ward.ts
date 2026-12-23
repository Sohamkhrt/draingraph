/**
 * Hindmata, Dadar-Parel, Mumbai: a real 1.6 km square of the city.
 * Ground, land cover, floor area and streets are baked from open data (see scripts/data).
 * The storm drains are inferred: Mumbai does not publish its pipe network.
 */
import data from "@/data/ward.json";
import type { Cell, City, DrainNode, PipeEdge, StreetEdge, Surface } from "./types";

export const GRID_SIZE = 80;
export const WARD_METRES = 1600;
export const CELL_METRES = WARD_METRES / GRID_SIZE;
/** BMC F/South ward: 417,551 people (1991 census, the last figure we could source) on 14 km². */
export const PEOPLE_PER_KM2 = 29_800;

const SURFACES: Surface[] = ["road", "commercial", "residential", "park", "open", "rail"];

/** Small seeded PRNG (mulberry32) so everything is identical on every load. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const cellIndex = (x: number, z: number) => z * GRID_SIZE + x;

/** Cell under a point given in metres from the ward centre (x east, z south). */
export function cellAt(x: number, z: number): number {
  const clamp = (v: number) =>
    Math.min(GRID_SIZE - 1, Math.max(0, Math.floor((v + WARD_METRES / 2) / CELL_METRES)));
  return cellIndex(clamp(x), clamp(z));
}

/** [id, name, x, z, intake m³/s, storage m³], all on real road cells. */
const NODE_TABLE: [string, string, number, number, number, number][] = [
  ["M01", "Dadar TT South", 59, 1, 0.7, 40],
  ["M02", "Chitra Cinema", 53, 10, 0.8, 50],
  ["M03", "Dadar Market", 46, 21, 0.9, 60],
  ["M04", "Hindmata Junction", 40, 30, 1.6, 120],
  ["M05", "Hindmata Flyover", 37, 38, 1.8, 140],
  ["M06", "St Xavier's Ground", 34, 46, 1.6, 120],
  ["M07", "Parel TT", 28, 52, 1.2, 100],
  ["M08", "Parel Village", 23, 63, 0.9, 70],
  ["M09", "Lalbaug Approach", 20, 74, 0.8, 70],
  ["M10", "Phalke Marg", 42, 14, 0.8, 50],
  ["M11", "Naigaon Cross", 48, 35, 0.9, 60],
  ["M12", "Govindji Keni Rd", 55, 42, 0.7, 50],
  ["M13", "Bhoiwada", 63, 50, 0.7, 40],
  ["M14", "Naigaon BDD", 68, 38, 0.7, 40],
  ["M15", "Tata Memorial", 46, 58, 0.7, 40],
  ["M16", "KEM Circle", 40, 63, 0.8, 50],
  ["M17", "KEM Gate", 47, 70, 0.7, 40],
  ["OUT", "To Britannia Pumping Stn", 19, 78, 0.8, 200],
  ["W01", "Senapati Bapat Marg", 11, 13, 1.6, 100],
  ["OUTW", "West drain", 1, 25, 1.4, 120],
];

/** [from, to, design capacity m³/s]. Everything runs down Dr Ambedkar Road to the south. */
const EDGE_TABLE: [string, string, number][] = [
  ["M01", "M02", 0.8],
  ["M02", "M03", 1.4],
  ["M10", "M03", 0.9],
  ["M03", "M04", 2.4],
  ["M14", "M12", 0.8],
  ["M12", "M11", 1.3],
  ["M11", "M04", 1.8],
  ["M04", "M05", 4.4],
  ["M05", "M06", 5.2],
  ["M13", "M15", 0.8],
  ["M17", "M16", 0.8],
  ["M15", "M16", 1.3],
  ["M16", "M07", 2.4],
  ["M06", "M07", 5.8],
  ["M07", "M08", 7.6],
  ["M08", "M09", 8.2],
  ["M09", "OUT", 8.8],
  ["W01", "OUTW", 2.2],
];

/** Discharge limit at each outfall, m³/s. Together about 25 mm/hr of runoff, the figure the CAG reported. */
export const OUTFALL_CAPACITY: Record<string, number> = { OUT: 10, OUTW: 4 };

export function loadCity(): City {
  const totalFloor = data.floorArea.reduce((s, v) => s + v, 0);
  const people = PEOPLE_PER_KM2 * (WARD_METRES / 1000) ** 2;
  const cells: Cell[] = data.height.map((terrainHeight, i) => ({
    x: i % GRID_SIZE,
    z: Math.floor(i / GRID_SIZE),
    surface: SURFACES[Number(data.surface[i])],
    terrainHeight,
    residents: (people * data.floorArea[i]) / totalFloor,
  }));

  const nodes: DrainNode[] = NODE_TABLE.map(
    ([id, name, x, z, intakeCapacity, storageCapacity]) => ({
      id,
      name,
      x,
      z,
      intakeCapacity,
      storageCapacity,
      isOutfall: id in OUTFALL_CAPACITY,
    }),
  );
  const edges: PipeEdge[] = EDGE_TABLE.map(([from, to, maxCapacity]) => ({
    id: `${from}-${to}`,
    from,
    to,
    maxCapacity,
  }));

  const streets: StreetEdge[] = (data.graph.edges as [number, number, number, number[][], string, string][]).map(
    ([a, b, length, points, kind, name]) => ({
      a,
      b,
      length,
      points: points as [number, number][],
      kind,
      name,
      cells: cellsAlong(points),
    }),
  );
  return {
    grid: { size: GRID_SIZE, cellMetres: CELL_METRES },
    cells,
    nodes,
    edges,
    corners: data.graph.nodes as [number, number][],
    streets,
  };
}

function cellsAlong(points: number[][]): number[] {
  const out = new Set<number>();
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1];
    const [x1, z1] = points[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 8));
    for (let k = 0; k <= n; k++) out.add(cellAt(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n));
  }
  return [...out];
}
