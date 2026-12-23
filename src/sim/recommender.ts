/**
 * Budget planner: which capital works prevent the most flood damage per rupee?
 * Lazy greedy search. Each candidate is priced by re-running the design storm.
 */
import { buildModel, createState, damageEstimate, FIXED_DT, floodedVolume, step } from "./hydrology";
import {
  BUDGET,
  INTERVENTION_INFO,
  patchCells,
  spent,
  toggleIntervention,
} from "./interventions";
import { FORECAST_SECONDS } from "./optimizer";
import type { Blockages, City, Intervention, InterventionKind } from "./types";

const TANK_CANDIDATES = 5;
const CULVERT_CANDIDATES = 6;
const TILE_CANDIDATES = 9;
/** Below this a work is noise, not a recommendation. */
const MIN_GAIN = 1_00_000;

export interface RecommendedWork {
  work: Intervention;
  place: string;
  /** Damage avoided when added on top of the works listed before it, ₹. */
  damageSaved: number;
}

export interface BudgetPlan {
  works: RecommendedWork[];
  rainMmHr: number;
  cost: number;
  damageBefore: number;
  damageAfter: number;
  volumeBefore: number;
  volumeAfter: number;
}

interface Candidate {
  works: Intervention[];
  cost: number;
  gain: number;
  /** Number of chosen candidates when `gain` was measured. */
  round: number;
}

function forecast(city: City, works: Intervention[], silt: Blockages, rain: number) {
  const model = buildModel(city, works, silt);
  const state = createState(city);
  const nodeLoad = new Float64Array(city.nodes.length);
  for (let t = 0; t < FORECAST_SECONDS; t += FIXED_DT) step(model, state, rain);
  state.nodes.forEach((n, i) => (nodeLoad[i] = n.load + n.surcharge));
  return {
    peakDepth: state.peakDepth,
    nodeLoad,
    damage: damageEstimate(model, state),
    volume: floodedVolume(model, state),
  };
}

/** Human-readable location for a work. */
export function placeName(city: City, work: Intervention): string {
  const name = (id: string) => city.nodes.find((n) => n.id === id)?.name ?? id;
  if (work.kind === "tank") return name(work.target);
  if (work.kind === "culvert") {
    const [from, to] = work.target.split("-");
    return `${name(from)} → ${name(to)}`;
  }
  const { x, z } = city.cells[Number(work.target)];
  let nearest = city.nodes[0];
  for (const node of city.nodes) {
    if (Math.hypot(node.x - x, node.z - z) < Math.hypot(nearest.x - x, nearest.z - z)) {
      nearest = node;
    }
  }
  return `near ${nearest.name}`;
}

function candidatesFor(city: City, base: ReturnType<typeof forecast>): Intervention[][] {
  const make = (kind: InterventionKind, target: string): Intervention => ({
    kind,
    target,
    cost: INTERVENTION_INFO[kind].cost,
  });
  const patchDepth = city.cells.map((cell, i) =>
    cell.surface === "river"
      ? 0
      : patchCells(city, i).reduce((sum, c) => sum + base.peakDepth[c], 0),
  );

  const nodes = city.nodes.map((node, i) => ({
    node,
    load: base.nodeLoad[i],
    ponding: patchDepth[node.z * city.grid.size + node.x],
  }));
  const tanks = nodes
    .filter((n) => !n.node.isOutfall)
    .sort((a, b) => b.ponding - a.ponding)
    .slice(0, TANK_CANDIDATES)
    .map((n) => [make("tank", n.node.id)]);

  const loadOf = new Map(nodes.map((n) => [n.node.id, n.load]));
  const busy = [...city.edges]
    .sort((a, b) => loadOf.get(b.from)! - loadOf.get(a.from)! || b.maxCapacity - a.maxCapacity)
    .slice(0, CULVERT_CANDIDATES);
  // Widening one pipe often just moves the bottleneck, so try pairs in series too.
  const pairs = busy.flatMap((a) => {
    const b = city.edges.find((e) => e.from === a.to);
    return b ? [[make("culvert", a.id), make("culvert", b.id)]] : [];
  });

  // Wettest places first, never two overlapping patches of the same kind.
  const order = patchDepth.map((_, i) => i).sort((a, b) => patchDepth[b] - patchDepth[a]);
  const wettest = (allowed: (centre: number) => boolean) => {
    const centres: number[] = [];
    for (const i of order) {
      if (centres.length >= TILE_CANDIDATES || patchDepth[i] <= 0) break;
      const { x, z } = city.cells[i];
      const clear = centres.every((c) => {
        const other = city.cells[c];
        return Math.abs(other.x - x) > 2 || Math.abs(other.z - z) > 2;
      });
      if (clear && allowed(i)) centres.push(i);
    }
    return centres;
  };
  // Rain gardens go beside the carriageway, never across it.
  const offRoad = (centre: number) =>
    patchCells(city, centre).every((c) => city.cells[c].surface !== "road");

  return [
    ...tanks,
    ...busy.map((e) => [make("culvert", e.id)]),
    ...pairs,
    ...wettest(offRoad).map((c) => [make("bioswale", String(c))]),
    ...wettest(() => true).map((c) => [make("pavement", String(c))]),
  ];
}

/** Adds every work in the bundle, or returns null if one is unaffordable or blocked. */
function addAll(city: City, list: Intervention[], bundle: Intervention[]): Intervention[] | null {
  let next = list;
  for (const work of bundle) {
    if (next.some((w) => w.kind === work.kind && w.target === work.target)) return null;
    const result = toggleIntervention(city, next, work.kind, work.target);
    if (!result.ok) return null;
    next = result.list;
  }
  return next;
}

/** Keeps `existing` works and spends what is left of the budget. Yields progress 0..1. */
export function* recommendWorks(
  city: City,
  existing: Intervention[],
  silt: Blockages,
  rainMmHr: number,
): Generator<number, BudgetPlan, void> {
  const before = forecast(city, existing, silt, rainMmHr);
  let list = existing;
  let current = before;
  const works: RecommendedWork[] = [];
  let pool: Candidate[] = (before.damage < MIN_GAIN ? [] : candidatesFor(city, before)).map(
    (bundle) => ({ works: bundle, cost: spent(bundle), gain: Infinity, round: -1 }),
  );
  const first = pool.length;
  let measured = 0;
  let progress = 0;

  for (let round = 0; pool.length > 0; round++) {
    let picked: { candidate: Candidate; list: Intervention[]; result: typeof before } | null = null;
    const results = new Map<Candidate, { list: Intervention[]; result: typeof before }>();
    while (pool.length > 0) {
      pool.sort((a, b) => b.gain / b.cost - a.gain / a.cost);
      const top = pool[0];
      if (top.gain < MIN_GAIN) break;
      if (top.round === round) {
        picked = { candidate: top, ...results.get(top)! };
        break;
      }
      const next = addAll(city, list, top.works);
      if (!next) {
        pool.shift();
        continue;
      }
      const result = forecast(city, next, silt, rainMmHr);
      top.gain = current.damage - result.damage;
      top.round = round;
      results.set(top, { list: next, result });
      measured++;
      // First pass is ~half the work; the rest follows the money.
      const scan = Math.min(1, measured / first) * 0.5;
      const spend = (spent(list) - spent(existing)) / Math.max(1, BUDGET - spent(existing));
      progress = Math.max(progress, Math.min(0.99, scan + spend * 0.49));
      yield progress;
    }
    if (!picked) break;
    const { candidate } = picked;
    // A bundle's saving is shared by cost across its parts.
    for (const work of candidate.works) {
      works.push({
        work,
        place: placeName(city, work),
        damageSaved: (candidate.gain * work.cost) / candidate.cost,
      });
    }
    list = picked.list;
    current = picked.result;
    pool = pool.filter((c) => c !== candidate);
  }

  return {
    works,
    rainMmHr,
    cost: works.reduce((sum, w) => sum + w.work.cost, 0),
    damageBefore: before.damage,
    damageAfter: current.damage,
    volumeBefore: before.volume,
    volumeAfter: current.volume,
  };
}
