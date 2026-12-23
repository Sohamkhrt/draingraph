/**
 * Fixed-timestep surface + pipe hydrology. Pure TypeScript with no DOM or
 * three.js imports, so it runs identically in the browser and in tests.
 */
import { cellIndex, GRID_SIZE, OUTFALL_CAPACITY } from "./ward";
import { lifelineCells, patchCells, TANK_VOLUME } from "./interventions";
import type {
  Blockages,
  City,
  Intervention,
  Metrics,
  SimulationState,
  Surface,
} from "./types";

export const FIXED_DT = 2; // simulated seconds per step
export const MAX_BLOCKAGE = 0.9;
export const FLOOD_DEPTH = 0.15; // m, the road-warning threshold

export const RUNOFF_C: Record<Surface, number> = {
  road: 0.9,
  commercial: 0.88,
  residential: 0.7,
  park: 0.2,
  open: 0.35,
  rail: 0.4,
};

/** Replacement land value used by the depth-damage estimate, ₹ per m². */
const VALUE_PER_M2: Record<Surface, number> = {
  road: 1500,
  commercial: 6000,
  residential: 3500,
  park: 200,
  open: 100,
  rail: 2500,
};

const TOTAL_OUTFALL = Object.values(OUTFALL_CAPACITY).reduce((s, v) => s + v, 0);
const FLOW_COEFF = 0.2; // share of the head difference moved per step (<= 0.25 is stable)
const SWALE_DEPTH_M = 0.35; // soil + ponding storage per bioswale cell
const SWALE_RATE = 2.0e-4; // m/s soak-in rate while storage remains
const TANK_INTAKE = 4; // m³/s drawn from surrounding streets
const INTAKE_RADIUS = 2;

/** Rational Method: Q = C·I·A, with I in mm/hr and A in m². Returns m³/s. */
export function rationalQ(c: number, intensityMmHr: number, areaM2: number): number {
  return (c * (intensityMmHr / 1000) * areaM2) / 3600;
}

/** Soak-away rate for water already ponded on a surface, m/s. */
export function infiltrationRate(c: number): number {
  return 2.5e-5 * (1 - c) * (1 - c);
}

/** Everything derived from the city, capital works and silt. Rebuild when any of those change. */
export interface Model {
  city: City;
  c: Float32Array;
  infiltration: Float32Array;
  swaleCapacity: Float32Array; // metres
  height: Float32Array;
  nodeCells: number[][];
  nodeCell: number[];
  order: number[];
  downstream: Int32Array;
  intake: Float64Array; // m³/s after blockage
  outflow: Float64Array; // m³/s after blockage and upgrades
  blockage: Float64Array;
  tankNodes: number[];
  tankCells: number[][];
  /** Cells carried above the flood by a raised road. */
  raised: Uint8Array;
}

function cellsAround(x: number, z: number, radius: number): number[] {
  const out: number[] = [];
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
      out.push(cellIndex(nx, nz));
    }
  }
  return out;
}

export function clampBlockage(b: number): number {
  return Number.isFinite(b) ? Math.min(MAX_BLOCKAGE, Math.max(0, b)) : 0;
}

export function buildModel(
  city: City,
  interventions: Intervention[],
  blockages: Blockages,
): Model {
  const n = city.cells.length;
  const c = new Float32Array(n);
  const infiltration = new Float32Array(n);
  const swaleCapacity = new Float32Array(n);
  const height = new Float32Array(n);
  city.cells.forEach((cell, i) => {
    c[i] = RUNOFF_C[cell.surface];
    infiltration[i] = infiltrationRate(c[i]);
    height[i] = cell.terrainHeight;
  });

  const upgraded = new Set<string>();
  const tankIds = new Set<string>();
  const raised = new Uint8Array(n);
  for (const work of interventions) {
    if (work.kind === "culvert") upgraded.add(work.target);
    else if (work.kind === "tank") tankIds.add(work.target);
    else if (work.kind === "lifeline") {
      for (const i of lifelineCells(city, work.target)) raised[i] = 1;
    }
    else {
      const swale = work.kind === "bioswale";
      for (const i of patchCells(city, Number(work.target))) {
        c[i] = Math.min(c[i], swale ? 0.2 : 0.4);
        infiltration[i] = swale ? 2.0e-5 : 1.2e-5;
        if (swale) swaleCapacity[i] = SWALE_DEPTH_M;
      }
    }
  }

  const index = new Map(city.nodes.map((node, i) => [node.id, i]));
  const count = city.nodes.length;
  const downstream = new Int32Array(count).fill(-1);
  const intake = new Float64Array(count);
  const outflow = new Float64Array(count);
  const blockage = new Float64Array(count);
  city.nodes.forEach((node, i) => {
    blockage[i] = clampBlockage(blockages[node.id] ?? 0);
    intake[i] = node.intakeCapacity * (1 - blockage[i]);
    if (node.isOutfall) outflow[i] = OUTFALL_CAPACITY[node.id] * (1 - blockage[i]);
  });
  for (const edge of city.edges) {
    const from = index.get(edge.from)!;
    downstream[from] = index.get(edge.to)!;
    outflow[from] =
      edge.maxCapacity * (upgraded.has(edge.id) ? 2 : 1) * (1 - blockage[from]);
  }

  // Upstream-first order (deepest nodes in the tree go first).
  const depthOf = (i: number): number => (downstream[i] < 0 ? 0 : 1 + depthOf(downstream[i]));
  const order = city.nodes.map((_, i) => i).sort((a, b) => depthOf(b) - depthOf(a));

  const nodeCell = city.nodes.map((node) => cellIndex(node.x, node.z));
  const nodeCells = city.nodes.map((node) => cellsAround(node.x, node.z, INTAKE_RADIUS));
  const tankNodes = city.nodes.flatMap((node, i) => (tankIds.has(node.id) ? [i] : []));
  const tankCells = tankNodes.map((i) =>
    cellsAround(city.nodes[i].x, city.nodes[i].z, 3),
  );

  return {
    city,
    c,
    infiltration,
    swaleCapacity,
    height,
    nodeCells,
    nodeCell,
    order,
    downstream,
    intake,
    outflow,
    blockage,
    tankNodes,
    tankCells,
    raised,
  };
}

export function createState(city: City): SimulationState {
  const n = city.cells.length;
  return {
    time: 0,
    waterDepth: new Float32Array(n),
    surfaceFlow: new Float32Array(n),
    peakDepth: new Float32Array(n),
    nodes: city.nodes.map(() => ({ stored: 0, load: 0, surcharge: 0 })),
    tankStored: new Float32Array(city.nodes.length),
    swaleStored: new Float32Array(n),
    volumes: { runoff: 0, infiltrated: 0, discharged: 0 },
    peakOverflow: 0,
  };
}

const scratch = new Float32Array(GRID_SIZE * GRID_SIZE);
const head = new Float32Array(GRID_SIZE * GRID_SIZE);

/** Removes up to `want` m³ of ponded water from `cells`, proportionally. Returns m³ taken. */
function withdraw(depth: Float32Array, cells: number[], want: number, area: number): number {
  if (want <= 0) return 0;
  let available = 0;
  for (const i of cells) available += depth[i] * area;
  if (available <= 0) return 0;
  const taken = Math.min(want, available);
  const keep = 1 - taken / available;
  for (const i of cells) depth[i] *= keep;
  return taken;
}

export function step(
  model: Model,
  state: SimulationState,
  rainMmHr: number,
  dt: number = FIXED_DT,
): void {
  const { c, infiltration, height, swaleCapacity } = model;
  const { waterDepth: depth, surfaceFlow, swaleStored, peakDepth, volumes } = state;
  const area = model.city.grid.cellMetres ** 2;
  const rain = Math.max(0, Number.isFinite(rainMmHr) ? rainMmHr : 0);
  const rainDepth = (rain / 1000 / 3600) * dt;

  // 1. Rainfall excess (Rational Method) and infiltration.
  for (let i = 0; i < depth.length; i++) {
    const added = c[i] * rainDepth;
    depth[i] += added;
    volumes.runoff += added * area;
    if (depth[i] <= 0) continue;
    let soaked = Math.min(depth[i], infiltration[i] * dt);
    if (swaleCapacity[i] > 0) {
      const swale = Math.min(
        depth[i] - soaked,
        SWALE_RATE * dt,
        swaleCapacity[i] - swaleStored[i],
      );
      if (swale > 0) {
        swaleStored[i] += swale;
        soaked += swale;
      }
    }
    depth[i] -= soaked;
    volumes.infiltrated += soaked * area;
  }

  // 2. Virtual-pipe transfer on total head to the four neighbours. Unrolled: this is the hot loop.
  scratch.fill(0);
  surfaceFlow.fill(0);
  for (let i = 0; i < head.length; i++) head[i] = height[i] + depth[i];
  const last = GRID_SIZE - 1;
  for (let z = 0; z < GRID_SIZE; z++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const i = z * GRID_SIZE + x;
      const d = depth[i];
      if (d < 1e-5) continue;
      const h = head[i];
      // Water leaves freely across the edge of the map.
      let west = x > 0 ? h - head[i - 1] : d;
      let east = x < last ? h - head[i + 1] : d;
      let north = z > 0 ? h - head[i - GRID_SIZE] : d;
      let south = z < last ? h - head[i + GRID_SIZE] : d;
      if (west < 0) west = 0;
      if (east < 0) east = 0;
      if (north < 0) north = 0;
      if (south < 0) south = 0;
      const total = (west + east + north + south) * FLOW_COEFF;
      if (total <= 0) continue;
      // Damping: a cell never gives away more than it holds, and very thin
      // films move more slowly than deep water.
      const mobile = d * Math.min(1, 0.25 + d * 6);
      const share = total > mobile ? (FLOW_COEFF * mobile) / total : FLOW_COEFF;
      const moved = Math.min(total, mobile);
      scratch[i] -= moved;
      surfaceFlow[i] = moved;
      let lost = 0;
      if (x > 0) scratch[i - 1] += west * share;
      else lost += west;
      if (x < last) scratch[i + 1] += east * share;
      else lost += east;
      if (z > 0) scratch[i - GRID_SIZE] += north * share;
      else lost += north;
      if (z < last) scratch[i + GRID_SIZE] += south * share;
      else lost += south;
      volumes.discharged += lost * share * area;
    }
  }
  for (let i = 0; i < depth.length; i++) depth[i] = Math.max(0, depth[i] + scratch[i]);

  // 3. Detention tanks skim nearby ponding.
  model.tankNodes.forEach((node, t) => {
    const room = TANK_VOLUME - state.tankStored[node];
    state.tankStored[node] += withdraw(
      depth,
      model.tankCells[t],
      Math.min(room, TANK_INTAKE * dt),
      area,
    );
  });

  // 4. Pipe network, upstream first.
  const inflow = new Float64Array(state.nodes.length);
  let overflow = 0;
  const tanks = new Set(model.tankNodes);
  for (const i of model.order) {
    const node = model.city.nodes[i];
    const s = state.nodes[i];
    const cap = model.outflow[i] * dt;
    s.stored += inflow[i];

    let ponded = 0;
    for (const j of model.nodeCells[i]) ponded += depth[j] * area;
    const headroom = Math.max(0, node.storageCapacity + cap - s.stored);
    const taken = withdraw(
      depth,
      model.nodeCells[i],
      Math.min(model.intake[i] * dt, headroom),
      area,
    );
    s.stored += taken;

    const demand = inflow[i] + Math.min(ponded, node.intakeCapacity * dt);
    s.load = cap > 0 ? demand / cap : demand > 0 ? 2 : 0;

    const flow = Math.min(s.stored, cap);
    s.stored -= flow;
    if (model.downstream[i] >= 0) inflow[model.downstream[i]] += flow;
    else volumes.discharged += flow;

    let excess = Math.max(0, s.stored - node.storageCapacity);
    if (excess > 0) {
      s.stored -= excess;
      if (tanks.has(i)) {
        const kept = Math.min(excess, TANK_VOLUME - state.tankStored[i]);
        state.tankStored[i] += kept;
        excess -= kept;
      }
      depth[model.nodeCell[i]] += excess / area;
    }
    s.surcharge = excess / dt;
    overflow += s.surcharge;

    // Once the storm passes, tanks bleed back into spare pipe capacity.
    if (rain === 0 && tanks.has(i) && flow < cap) {
      const release = Math.min(state.tankStored[i], (cap - flow) * 0.5);
      state.tankStored[i] -= release;
      s.stored += release;
    }
  }

  for (let i = 0; i < depth.length; i++) {
    if (depth[i] > peakDepth[i]) peakDepth[i] = depth[i];
  }
  state.peakOverflow = Math.max(state.peakOverflow, overflow);
  state.time += dt;
}

/** Ponded water standing deeper than a 5 cm nuisance film, m³. */
export function floodedVolume(model: Model, state: SimulationState): number {
  const area = model.city.grid.cellMetres ** 2;
  let volume = 0;
  for (let i = 0; i < state.waterDepth.length; i++) {
    const excess = state.waterDepth[i] - 0.05;
    if (excess > 0) volume += excess * area;
  }
  return volume;
}

/** Depth-damage estimate from the peak depth each cell has seen, ₹. */
export function damageEstimate(model: Model, state: SimulationState): number {
  const area = model.city.grid.cellMetres ** 2;
  let total = 0;
  model.city.cells.forEach((cell, i) => {
    const fraction = Math.min(1, Math.max(0, (state.peakDepth[i] - FLOOD_DEPTH) / 0.85));
    total += fraction * VALUE_PER_M2[cell.surface] * area;
  });
  return total;
}

export function computeMetrics(
  model: Model,
  state: SimulationState,
  rainMmHr: number,
): Metrics {
  const area = model.city.grid.cellMetres ** 2;
  let flooded = 0;
  let people = 0;
  let q = 0;
  for (let i = 0; i < state.waterDepth.length; i++) {
    if (state.waterDepth[i] > FLOOD_DEPTH) {
      flooded++;
      people += model.city.cells[i].residents;
    }
    q += rationalQ(model.c[i], rainMmHr, area);
  }
  let healthy = 0;
  let design = 0;
  model.city.nodes.forEach((node, i) => {
    const edge = model.city.edges.find((e) => e.from === node.id);
    const base = Math.min(node.intakeCapacity, edge?.maxCapacity ?? OUTFALL_CAPACITY[node.id]);
    design += base;
    healthy += Math.min(node.intakeCapacity * (1 - model.blockage[i]), model.outflow[i]);
    // Upgrades raise conveyance beyond what the gullies alone can deliver.
    if (edge && model.outflow[i] > edge.maxCapacity) healthy += base * 0.4;
  });
  const capacity = TOTAL_OUTFALL * (healthy / design);
  return {
    timeSeconds: state.time,
    runoffCapacityPct: q > 0 ? Math.min(100, (100 * capacity) / q) : 100,
    floodedAreaPct: (100 * flooded) / model.city.cells.length,
    floodedVolume: floodedVolume(model, state),
    overflowLps: state.nodes.reduce((sum, s) => sum + s.surcharge, 0) * 1000,
    peakOverflowLps: state.peakOverflow * 1000,
    rationalPeakQ: q,
    damage: damageEstimate(model, state),
    peopleAffected: people,
  };
}
