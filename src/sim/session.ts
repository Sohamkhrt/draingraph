/**
 * Mutable game session: the live ward plus a "no capital works, no desilting"
 * shadow run of the same storm, used to price the damage prevented.
 * Framework agnostic; React only reads snapshots of it.
 */
import { generateCity } from "./cityGenerator";
import {
  buildModel,
  clampBlockage,
  computeMetrics,
  createState,
  FIXED_DT,
  step,
  type Model,
} from "./hydrology";
import { BUDGET, patchCells, spent, toggleIntervention } from "./interventions";
import type {
  Blockages,
  City,
  Intervention,
  InterventionKind,
  Metrics,
  SimulationState,
} from "./types";

/** Simulated seconds per real second at 1x. */
export const BASE_RATE = 60;
const SAMPLE_SECONDS = 60;
const HISTORY_LIMIT = 90;

export interface Sample {
  minute: number;
  rain: number;
  overflow: number;
}

export interface Snapshot extends Metrics {
  damagePrevented: number;
  budgetRemaining: number;
  history: Sample[];
  interventions: Intervention[];
  blockages: Blockages;
  /** The same storm with no works and no desilting. */
  before: Metrics;
}

/** "live" is the player's ward; "before" is the do-nothing shadow run. */
export type Layer = "live" | "before";

export interface SavedSession {
  interventions: Intervention[];
  injected: Blockages;
  blockages: Blockages;
}

export class Session {
  readonly city: City = generateCity();
  interventions: Intervention[] = [];
  /** Silt as injected by the player; the shadow run keeps all of it. */
  injected: Blockages = {};
  /** Silt currently in the live network. */
  blockages: Blockages = {};
  rain = 50;
  playing = true;
  speed = 1;
  /** Storm time to hold at, in simulated seconds, or null to run on. */
  holdAt: number | null = null;
  /** Bumped whenever works or silt change, so the 3D scene can rebuild. */
  revision = 0;

  model!: Model;
  state!: SimulationState;
  private shadowModel!: Model;
  private shadow!: SimulationState;
  private history: Sample[] = [];
  private accumulator = 0;

  constructor() {
    this.rebuild();
    this.reset();
  }

  private rebuild() {
    this.model = buildModel(this.city, this.interventions, this.blockages);
    this.shadowModel = buildModel(this.city, [], this.injected);
    this.revision++;
  }

  configure(next: {
    rain?: number;
    playing?: boolean;
    speed?: number;
    holdAt?: number | null;
  }) {
    if (next.holdAt !== undefined) this.holdAt = next.holdAt;
    this.rain = next.rain ?? this.rain;
    this.playing = next.playing ?? this.playing;
    this.speed = next.speed ?? this.speed;
  }

  /** Target of the tile work of `kind` whose 3×3 patch covers `cell`, if any. */
  workCovering(kind: InterventionKind, cell: number): string | null {
    const hit = this.interventions.find(
      (w) => w.kind === kind && patchCells(this.city, Number(w.target)).includes(cell),
    );
    return hit?.target ?? null;
  }

  reset() {
    this.state = createState(this.city);
    this.shadow = createState(this.city);
    this.history = [];
    this.accumulator = 0;
  }

  /** Advances by wall-clock seconds using fixed steps. */
  advance(realSeconds: number) {
    if (!this.playing) return;
    // Cap the backlog so a background tab doesn't freeze the page on return.
    this.accumulator += Math.min(realSeconds, 0.1) * BASE_RATE * this.speed;
    while (this.accumulator >= FIXED_DT) {
      if (this.holdAt !== null && this.state.time >= this.holdAt) {
        this.accumulator = 0;
        return;
      }
      this.accumulator -= FIXED_DT;
      this.tick();
    }
  }

  tick() {
    step(this.model, this.state, this.rain);
    step(this.shadowModel, this.shadow, this.rain);
    if (this.state.time % SAMPLE_SECONDS === 0) {
      const overflow = this.state.nodes.reduce((sum, n) => sum + n.surcharge, 0) * 1000;
      this.history.push({
        minute: this.state.time / 60,
        rain: this.rain,
        overflow: Math.round(overflow),
      });
      if (this.history.length > HISTORY_LIMIT) this.history.shift();
    }
  }

  toggleWork(kind: InterventionKind, target: string): string | null {
    const result = toggleIntervention(this.city, this.interventions, kind, target);
    if (!result.ok) return result.reason;
    this.interventions = result.list;
    this.rebuild();
    return null;
  }

  setWorks(works: Intervention[]) {
    this.interventions = works;
    this.rebuild();
  }

  layer(which: Layer): {
    state: SimulationState;
    blockages: Blockages;
    works: Intervention[];
  } {
    return which === "live"
      ? { state: this.state, blockages: this.blockages, works: this.interventions }
      : { state: this.shadow, blockages: this.injected, works: [] };
  }

  save(): SavedSession {
    const { interventions, injected, blockages } = this;
    return { interventions, injected, blockages };
  }

  /** Puts works and silt back and restarts the storm. */
  restore(saved: SavedSession) {
    this.interventions = saved.interventions;
    this.injected = saved.injected;
    this.blockages = saved.blockages;
    this.rebuild();
    this.reset();
  }

  setBlockage(nodeId: string, value: number) {
    const b = clampBlockage(value);
    this.injected = { ...this.injected, [nodeId]: b };
    this.blockages = { ...this.blockages, [nodeId]: b };
    this.rebuild();
  }

  setBlockages(map: Blockages) {
    this.injected = { ...map };
    this.blockages = { ...map };
    this.rebuild();
  }

  desilt(nodeIds: string[]) {
    const next = { ...this.blockages };
    for (const id of nodeIds) next[id] = 0;
    this.blockages = next;
    this.rebuild();
  }

  snapshot(): Snapshot {
    const metrics = computeMetrics(this.model, this.state, this.rain);
    const before = computeMetrics(this.shadowModel, this.shadow, this.rain);
    return {
      ...metrics,
      before,
      damagePrevented: Math.max(0, before.damage - metrics.damage),
      budgetRemaining: BUDGET - spent(this.interventions),
      history: [...this.history],
      interventions: this.interventions,
      blockages: this.blockages,
    };
  }
}
