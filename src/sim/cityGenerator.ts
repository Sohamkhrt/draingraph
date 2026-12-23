import type { Building, Cell, City, DrainNode, PipeEdge, Surface, Tree } from "./types";

export const GRID_SIZE = 64;
export const WARD_METRES = 2000;
export const CELL_METRES = WARD_METRES / GRID_SIZE;

export const ROAD_ROWS = [10, 22, 33, 34, 46, 55];
export const ROAD_COLS = [10, 24, 38, 39, 50];
export const ROUNDABOUT = { x: 24, z: 33.5, radius: 3.6 };
/** The sag where the two arterials cross. */
export const LOW_JUNCTION = { x: 38.5, z: 33.5 };

/** Small seeded PRNG (mulberry32) so the ward is identical on every load. */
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

function bump(x: number, z: number, cx: number, cz: number, sigma: number): number {
  return Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * sigma * sigma));
}

function riverCentre(z: number): number {
  return 60 + Math.sin(z / 10) * 1.1;
}

function isRiver(x: number, z: number): boolean {
  return Math.abs(x - riverCentre(z)) <= 1.8;
}

function isRoad(x: number, z: number): boolean {
  if (x < 2 || x > 56 || z < 2 || z > 61) {
    // The trunk arterial continues to a bridge approach at the river.
    return (z === 33 || z === 34) && x >= 2 && x <= 57;
  }
  const d = Math.hypot(x - ROUNDABOUT.x, z - ROUNDABOUT.z);
  if (d < 1.6) return false;
  if (d <= ROUNDABOUT.radius) return true;
  return ROAD_ROWS.includes(z) || ROAD_COLS.includes(x);
}

function hillHeight(x: number, z: number): number {
  return 7 * bump(x, z, 4, 4, 7) + 5 * bump(x, z, 3, 58, 6);
}

function surfaceAt(x: number, z: number): Surface {
  if (isRiver(x, z)) return "river";
  if (isRoad(x, z)) return "road";
  if (Math.hypot(x - ROUNDABOUT.x, z - ROUNDABOUT.z) < 1.6) return "park";
  if (x >= 11 && x <= 22 && z >= 36 && z <= 44) return "park";
  if (x >= 41 && x <= 48 && z >= 13 && z <= 20) return "park";
  if (x >= 52 && x <= 57) return "park";
  if (x > 57 || hillHeight(x, z) > 1.6 || x < 2 || z < 2 || z > 61) return "open";
  if (x >= 26 && x <= 49 && z >= 24 && z <= 44) return "commercial";
  return "residential";
}

function elevationAt(x: number, z: number, surface: Surface): number {
  if (surface === "river") return -1.6;
  let h = 1.2 + Math.max(0, 57 - x) * 0.085; // regional fall toward the river
  h += Math.abs(z - 33.5) * 0.035; // shallow valley along the trunk arterial
  h += hillHeight(x, z);
  h -= 1.7 * bump(x, z, LOW_JUNCTION.x, LOW_JUNCTION.z, 4.5);
  h -= 0.7 * bump(x, z, 24, 47, 3.5);
  if (surface === "road") h -= 0.22; // carriageway sits below the kerb
  return h;
}

/** [id, name, x, z, intake m3/s, storage m3] */
const NODE_TABLE: [string, string, number, number, number, number][] = [
  ["M01", "Temple Rd West", 10, 22, 2.4, 60],
  ["M02", "Temple Rd", 24, 22, 2.8, 70],
  ["M03", "Lake View West", 10, 46, 2.4, 60],
  ["M04", "Lake View", 24, 46, 3.2, 80],
  ["M05", "Gandhi Circle", 24, 31, 4.0, 120],
  ["M06", "Station Rd West", 10, 33, 2.6, 70],
  ["M07", "Market St", 31, 33, 3.4, 90],
  ["M08", "Central Junction", 38, 33, 5.0, 150],
  ["M09", "North Gate", 38, 10, 2.4, 60],
  ["M10", "College Rd", 38, 22, 3.0, 80],
  ["M11", "Hill Foot", 24, 10, 2.4, 60],
  ["M12", "South Gate", 38, 55, 2.4, 60],
  ["M13", "Bazaar Rd", 38, 46, 3.0, 80],
  ["M14", "IT Park", 45, 34, 3.6, 100],
  ["M15", "River Cross", 50, 34, 4.0, 130],
  ["M16", "Green North", 50, 10, 2.4, 60],
  ["M17", "East Link N", 50, 22, 2.8, 70],
  ["M18", "Depot Rd", 50, 55, 2.4, 60],
  ["M19", "East Link S", 50, 46, 2.8, 70],
  ["OUT", "River Outfall", 56, 34, 4.0, 200],
];

/** [from, to, design capacity m3/s]. The graph is a tree draining to OUT. */
const EDGE_TABLE: [string, string, number][] = [
  ["M01", "M02", 2.2],
  ["M02", "M05", 3.8],
  ["M03", "M04", 2.2],
  ["M04", "M05", 3.8],
  ["M06", "M05", 2.4],
  ["M05", "M07", 8.0],
  ["M07", "M08", 9.0],
  ["M11", "M09", 2.2],
  ["M09", "M10", 3.6],
  ["M10", "M08", 4.6],
  ["M12", "M13", 2.2],
  ["M13", "M08", 4.2],
  ["M08", "M14", 13.0],
  ["M14", "M15", 14.0],
  ["M16", "M17", 2.2],
  ["M17", "M15", 3.6],
  ["M18", "M19", 2.2],
  ["M19", "M15", 3.6],
  ["M15", "OUT", 20.0],
];

export const OUTFALL_CAPACITY = 24;

export function generateCity(seed = 2027): City {
  const rand = seededRandom(seed);
  const cells: Cell[] = [];
  for (let z = 0; z < GRID_SIZE; z++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const surface = surfaceAt(x, z);
      cells.push({ x, z, surface, terrainHeight: elevationAt(x, z, surface) });
    }
  }

  const nodes: DrainNode[] = NODE_TABLE.map(
    ([id, name, x, z, intakeCapacity, storageCapacity]) => ({
      id,
      name,
      x,
      z,
      intakeCapacity,
      storageCapacity,
      isOutfall: id === "OUT",
    }),
  );
  const edges: PipeEdge[] = EDGE_TABLE.map(([from, to, maxCapacity]) => ({
    id: `${from}-${to}`,
    from,
    to,
    maxCapacity,
  }));

  const buildings: Building[] = [];
  const trees: Tree[] = [];
  for (const cell of cells) {
    const { x, z, surface } = cell;
    if (surface === "commercial" || surface === "residential") {
      const commercial = surface === "commercial";
      if (rand() > (commercial ? 0.78 : 0.62)) {
        if (rand() < 0.3) trees.push({ x, z, scale: 0.6 + rand() * 0.4 });
        continue;
      }
      // Keep the sag low-rise so flooding there is never hidden behind towers.
      const toSag = Math.hypot(x - LOW_JUNCTION.x, z - LOW_JUNCTION.z);
      const tall = commercial && toSag > 7 && rand() < 0.12;
      buildings.push({
        x: x + (rand() - 0.5) * 0.1,
        z: z + (rand() - 0.5) * 0.1,
        width: 0.58 + rand() * 0.26,
        depth: 0.58 + rand() * 0.26,
        height: commercial
          ? toSag < 7
            ? 0.5 + rand() * 0.5
            : 0.9 + rand() * 0.9 + (tall ? 1 + rand() * 1.4 : 0)
          : 0.4 + rand() * 0.45,
        kind: surface,
        tint: rand(),
      });
    } else if (surface === "park" || surface === "open") {
      if (rand() < (surface === "park" ? 0.55 : 0.28)) {
        trees.push({
          x: x + (rand() - 0.5) * 0.7,
          z: z + (rand() - 0.5) * 0.7,
          scale: 0.7 + rand() * 0.7,
        });
      }
    }
  }

  return {
    grid: { size: GRID_SIZE, cellMetres: CELL_METRES },
    cells,
    nodes,
    edges,
    buildings,
    trees,
    roundabout: ROUNDABOUT,
  };
}
