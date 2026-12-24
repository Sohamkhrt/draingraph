/**
 * One round of the game: the player's ward plus a ₹0 shadow run of the same storm.
 * Framework agnostic; React only reads snapshots of it.
 */
import { AccessMap, type Route } from "./access";
import { SCENARIOS, SILT_CHOKE, STORM_SECONDS, rainAt, type Result, type ScenarioId, type SiltEvent } from "./game";
import { buildModel, computeMetrics, createState, FIXED_DT, step, type Model } from "./hydrology";
import { BUDGET, CREW_COST, patchCells, spent, toggleIntervention } from "./interventions";
import { createTraffic, stepTraffic, type Traffic } from "./traffic";
import { loadCity } from "./ward";
import type { Blockages, Intervention, InterventionKind, Metrics, SimulationState } from "./types";

/** Storm seconds per real second at 1x. */
export const BASE_RATE = 60;
const CHECK_SECONDS = 20;

/** Can the ambulance reach KEM Hospital by street? */
export interface Access {
  route: Route | null;
  /** Total time without a passable route, s. */
  cutSeconds: number;
}

/** One ward under one storm. */
interface Run {
  model: Model;
  state: SimulationState;
  traffic: Traffic;
  access: Access;
  blockages: Blockages;
  peakVolume: number;
  peakAreaPct: number;
}

export interface Snapshot extends Metrics, Result {
  rain: number;
  budgetRemaining: number;
  interventions: Intervention[];
  blockages: Blockages;
  peakAreaPct: number;
  crews: number;
  hospitalCutSeconds: number;
  baselineCutSeconds: number;
  done: boolean;
}

/** "live" is the player's ward; "before" is the ₹0 shadow run. */
export type Layer = "live" | "before";

export class Session {
  readonly city = loadCity();
  readonly accessMap = new AccessMap(this.city);
  scenarioId: ScenarioId = "ward-a";
  interventions: Intervention[] = [];
  playing = false;
  speed = 1;
  /** Crews sent this storm. */
  crews = 0;
  /** Bumped whenever works or silt change, so the 3D scene can rebuild. */
  revision = 0;
  /** Silt events that have happened and not yet been announced to the player. */
  private alerts: SiltEvent[] = [];
  private live!: Run;
  private shadow!: Run;
  private accumulator = 0;

  constructor() {
    this.reset();
  }

  get scenario() {
    return SCENARIOS[this.scenarioId];
  }

  get state(): SimulationState {
    return this.live.state;
  }

  get done(): boolean {
    return this.live.state.time >= STORM_SECONDS;
  }

  /** Rain falling right now, mm/hr. Dry until the storm is started. */
  get rainNow(): number {
    return this.playing ? rainAt(this.scenario.peak, this.live.state.time) : 0;
  }

  private newRun(works: Intervention[]): Run {
    return {
      model: buildModel(this.city, works, {}),
      state: createState(this.city),
      traffic: createTraffic(this.city),
      access: { route: this.accessMap.dry, cutSeconds: 0 },
      blockages: {},
      peakVolume: 0,
      peakAreaPct: 0,
    };
  }

  /** Back to a dry street with clean drains. Works stay in place. */
  reset(scenarioId: ScenarioId = this.scenarioId) {
    this.scenarioId = scenarioId;
    this.live = this.newRun(this.interventions);
    this.shadow = this.newRun([]);
    this.playing = false;
    this.accumulator = 0;
    this.crews = 0;
    this.alerts = [];
    this.revision++;
  }

  private rebuild(run: Run, works: Intervention[]) {
    run.model = buildModel(this.city, works, run.blockages);
    this.revision++;
  }

  get budgetRemaining(): number {
    return BUDGET - spent(this.interventions) - this.crews * CREW_COST;
  }

  toggleWork(kind: InterventionKind, target: string): string | null {
    const result = toggleIntervention(this.city, this.interventions, kind, target);
    if (!result.ok) return result.reason;
    this.setWorks(result.list);
    return null;
  }

  setWorks(works: Intervention[]) {
    this.interventions = works;
    this.rebuild(this.live, works);
  }

  /** The surface work covering `cell`, if any. */
  workCovering(cell: number): Intervention | null {
    return (
      this.interventions.find(
        (w) =>
          (w.kind === "pavement" || w.kind === "bioswale") &&
          patchCells(this.city, Number(w.target)).includes(cell),
      ) ?? null
    );
  }

  /** Sends a crew to clear one choked drain. Returns why it couldn't, or null. */
  dispatch(nodeId: string): string | null {
    if (!(this.live.blockages[nodeId] > 0)) return "That drain is already clear.";
    if (this.budgetRemaining < CREW_COST) return "No budget left for a crew.";
    this.crews++;
    this.live.blockages = { ...this.live.blockages, [nodeId]: 0 };
    this.rebuild(this.live, this.interventions);
    return null;
  }

  /** Starts the rain at the given speed. */
  start(speed: number) {
    this.speed = speed;
    this.playing = true;
  }

  setSpeed(speed: number) {
    this.speed = speed;
  }

  stop() {
    this.playing = false;
  }

  takeAlerts(): SiltEvent[] {
    const out = this.alerts;
    this.alerts = [];
    return out;
  }

  /** Advances by wall-clock seconds using fixed steps. */
  advance(realSeconds: number) {
    if (!this.playing) return;
    // Cap the backlog so a background tab doesn't freeze the page on return.
    this.accumulator += Math.min(realSeconds, 0.1) * BASE_RATE * this.speed;
    while (this.accumulator >= FIXED_DT && !this.done) {
      this.accumulator -= FIXED_DT;
      this.tick();
    }
  }

  tick() {
    const time = this.live.state.time;
    for (const event of this.scenario.events) {
      if (time !== event.at * BASE_RATE) continue;
      for (const run of [this.live, this.shadow]) {
        run.blockages = { ...run.blockages, [event.nodeId]: SILT_CHOKE };
        this.rebuild(run, run === this.live ? this.interventions : []);
      }
      this.alerts.push(event);
    }
    const rain = rainAt(this.scenario.peak, time);
    for (const run of [this.live, this.shadow]) {
      step(run.model, run.state, rain);
      stepTraffic(this.city, run.traffic, run.state.waterDepth, FIXED_DT);
      if (run.state.time % CHECK_SECONDS !== 0) continue;
      const route = this.accessMap.route(run.state.waterDepth);
      run.access = { route, cutSeconds: run.access.cutSeconds + (route ? 0 : CHECK_SECONDS) };
      const metrics = computeMetrics(run.model, run.state, rain);
      run.peakVolume = Math.max(run.peakVolume, metrics.floodedVolume);
      run.peakAreaPct = Math.max(run.peakAreaPct, metrics.floodedAreaPct);
    }
  }

  layer(which: Layer) {
    const run = which === "live" ? this.live : this.shadow;
    const { state, traffic, access, blockages } = run;
    return { state, traffic, access, blockages, works: which === "live" ? this.interventions : [] };
  }

  snapshot(): Snapshot {
    const metrics = computeMetrics(this.live.model, this.live.state, this.rainNow);
    const baseline = computeMetrics(this.shadow.model, this.shadow.state, this.rainNow);
    return {
      ...metrics,
      rain: this.rainNow,
      budgetRemaining: this.budgetRemaining,
      interventions: this.interventions,
      blockages: this.live.blockages,
      peakAreaPct: this.live.peakAreaPct,
      crews: this.crews,
      hospitalCutSeconds: this.live.access.cutSeconds,
      baselineCutSeconds: this.shadow.access.cutSeconds,
      volume: this.live.peakVolume,
      baselineVolume: this.shadow.peakVolume,
      baselineDamage: baseline.damage,
      spent: spent(this.interventions) + this.crews * CREW_COST,
      done: this.done,
    };
  }
}
