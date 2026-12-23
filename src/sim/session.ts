/**
 * Mutable game session: the live ward plus a "no capital works, no desilting"
 * shadow run of the same storm, used to price the damage prevented.
 * Framework agnostic; React only reads snapshots of it.
 */
import { AccessMap, type Route } from "./access";
import { createTraffic, stepTraffic, strandedCount, type Traffic } from "./traffic";
import { loadCity } from "./ward";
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
const ACCESS_SECONDS = 20;
const HISTORY_LIMIT = 90;

/**
 * 26 July 2005, Santacruz gauge: over 190 mm fell between 14:30 and 15:30 and 481 mm by
 * 18:30, so the later three hours average 97 mm/hr.
 */
export const JULY_2005 = { firstHour: 190, after: 97, hours: 4 };
export type Storm = "steady" | "july2005";

/** Can the ambulance reach KEM Hospital by street? */
export interface Access {
  route: Route | null;
  /** Dry-day travel time, minutes. */
  dryMinutes: number;
  /** Storm time when the hospital was first cut off, s, or null. */
  cutAt: number | null;
  /** Total time without a passable route, s. */
  cutSeconds: number;
}

/** One ward under one storm. */
interface Run {
  model: Model;
  state: SimulationState;
  traffic: Traffic;
  access: Access;
}

export interface Impact extends Metrics {
  access: Access;
  vehiclesStranded: number;
}

export interface Sample {
  minute: number;
  rain: number;
  overflow: number;
}

export interface Snapshot extends Impact {
  damagePrevented: number;
  budgetRemaining: number;
  history: Sample[];
  interventions: Intervention[];
  blockages: Blockages;
  /** The same storm with no works and no desilting. */
  before: Impact;
}

/** "live" is the player's ward; "before" is the do-nothing shadow run. */
export type Layer = "live" | "before";

export interface SavedSession {
  interventions: Intervention[];
  injected: Blockages;
  blockages: Blockages;
}

export class Session {
  readonly city: City = loadCity();
  interventions: Intervention[] = [];
  /** Silt as injected by the player; the shadow run keeps all of it. */
  injected: Blockages = {};
  /** Silt currently in the live network. */
  blockages: Blockages = {};
  /** Rain set by the slider, mm/hr. Ignored while a recorded storm plays. */
  rain = 50;
  storm: Storm = "steady";
  playing = true;
  speed = 1;
  /** Storm time to hold at, in simulated seconds, or null to run on. */
  holdAt: number | null = null;
  /** Bumped whenever works or silt change, so the 3D scene can rebuild. */
  revision = 0;

  readonly accessMap = new AccessMap(this.city);
  private live!: Run;
  private shadow!: Run;
  private history: Sample[] = [];
  private accumulator = 0;

  constructor() {
    this.live = this.newRun(buildModel(this.city, [], {}));
    this.shadow = this.newRun(this.live.model);
  }

  get state(): SimulationState {
    return this.live.state;
  }

  /** Rain falling right now, mm/hr. */
  get rainNow(): number {
    if (this.storm === "steady") return this.rain;
    const t = this.live.state.time;
    if (t < 3600) return JULY_2005.firstHour;
    return t < JULY_2005.hours * 3600 ? JULY_2005.after : 0;
  }

  private newRun(model: Model): Run {
    return {
      model,
      state: createState(this.city),
      traffic: createTraffic(this.city),
      access: {
        route: this.accessMap.dry,
        dryMinutes: this.accessMap.dry.minutes,
        cutAt: null,
        cutSeconds: 0,
      },
    };
  }

  private rebuild() {
    this.live.model = buildModel(this.city, this.interventions, this.blockages);
    this.shadow.model = buildModel(this.city, [], this.injected);
    this.updateAccess(this.live, 0);
    this.updateAccess(this.shadow, 0);
    this.revision++;
  }

  private updateAccess(run: Run, seconds: number) {
    const route = this.accessMap.route(run.state.waterDepth, run.model.raised);
    run.access = {
      ...run.access,
      route,
      cutAt: run.access.cutAt ?? (route ? null : run.state.time),
      cutSeconds: run.access.cutSeconds + (route ? 0 : seconds),
    };
  }

  configure(next: {
    rain?: number;
    storm?: Storm;
    playing?: boolean;
    speed?: number;
    holdAt?: number | null;
  }) {
    if (next.holdAt !== undefined) this.holdAt = next.holdAt;
    this.rain = next.rain ?? this.rain;
    this.storm = next.storm ?? this.storm;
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
    this.live = this.newRun(this.live.model);
    this.shadow = this.newRun(this.shadow.model);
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
    const rain = this.rainNow;
    for (const run of [this.live, this.shadow]) {
      step(run.model, run.state, rain);
      stepTraffic(this.city, run.traffic, run.state.waterDepth, run.model.raised, FIXED_DT);
      if (run.state.time % ACCESS_SECONDS === 0) this.updateAccess(run, ACCESS_SECONDS);
    }
    if (this.state.time % SAMPLE_SECONDS === 0) {
      const overflow = this.state.nodes.reduce((sum, n) => sum + n.surcharge, 0) * 1000;
      this.history.push({
        minute: this.state.time / 60,
        rain,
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
    traffic: Traffic;
    access: Access;
    raised: Uint8Array;
    blockages: Blockages;
    works: Intervention[];
  } {
    const { state, traffic, access, model } = which === "live" ? this.live : this.shadow;
    const run = { state, traffic, access, raised: model.raised };
    return which === "live"
      ? { ...run, blockages: this.blockages, works: this.interventions }
      : { ...run, blockages: this.injected, works: [] };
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
    const impact = (run: Run): Impact => ({
      ...computeMetrics(run.model, run.state, this.rainNow),
      access: run.access,
      vehiclesStranded: strandedCount(run.traffic),
    });
    const metrics = impact(this.live);
    const before = impact(this.shadow);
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
