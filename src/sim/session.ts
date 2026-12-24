/**
 * One storm over three wards at once: the old drains, today's with tanks, and the proposal.
 * Framework agnostic; React only reads it.
 */
import { proposal, rainAt, STORM_SECONDS, TODAY } from "./concept";
import { buildModel, createState, FIXED_DT, step, type Model } from "./hydrology";
import { createTraffic, stepTraffic, type Traffic } from "./traffic";
import { loadCity } from "./ward";
import type { Intervention, SimulationState } from "./types";

/** Storm seconds per real second. */
export const BASE_RATE = 120;

/** "old" is pipes alone, "today" adds the two tanks, "new" adds the sponge blocks. */
export type Layer = "old" | "today" | "new";

interface Run {
  model: Model;
  state: SimulationState;
  traffic: Traffic;
  works: Intervention[];
}

/** A street cell counts as flooded above this depth, m: about ankle deep. */
const ANKLE = 0.15;

export class Session {
  readonly city = loadCity();
  peak = 65;
  playing = false;
  private runs!: Record<Layer, Run>;
  private accumulator = 0;

  constructor() {
    this.reset();
  }

  /** The run the camera is showing. */
  shown: Layer = "old";

  show(which: Layer) {
    this.shown = which;
  }

  get state(): SimulationState {
    return this.runs[this.shown].state;
  }

  get done(): boolean {
    return this.state.time >= STORM_SECONDS;
  }

  get rainNow(): number {
    return this.playing ? rainAt(this.peak, this.state.time) : 0;
  }

  private newRun(works: Intervention[]): Run {
    return {
      model: buildModel(this.city, works, {}),
      state: createState(this.city),
      traffic: createTraffic(this.city),
      works,
    };
  }

  /** Back to dry streets. */
  reset(peak: number = this.peak) {
    this.peak = peak;
    this.runs = { old: this.newRun([]), today: this.newRun(TODAY), new: this.newRun(proposal(this.city)) };
    this.playing = false;
    this.accumulator = 0;
  }

  start() {
    this.playing = true;
  }

  /** Advances by wall-clock seconds using fixed steps. */
  advance(realSeconds: number) {
    if (!this.playing) return;
    // Cap the backlog so a background tab doesn't freeze the page on return.
    this.accumulator += Math.min(realSeconds, 0.1) * BASE_RATE;
    while (this.accumulator >= FIXED_DT && !this.done) {
      this.accumulator -= FIXED_DT;
      this.tick();
    }
    if (this.done) this.playing = false;
  }

  tick() {
    const rain = rainAt(this.peak, this.state.time);
    for (const run of Object.values(this.runs)) {
      step(run.model, run.state, rain);
      stepTraffic(this.city, run.traffic, run.state.waterDepth, FIXED_DT);
    }
  }

  layer(which: Layer) {
    return this.runs[which];
  }

  /** Street area that has been more than ankle deep, hectares, and the deepest it got, m. */
  flooded(which: Layer): { hectares: number; deepest: number } {
    const { peakDepth } = this.runs[which].state;
    let cells = 0;
    let deepest = 0;
    this.city.cells.forEach((cell, i) => {
      if (cell.surface !== "road") return;
      if (peakDepth[i] > ANKLE) cells++;
      deepest = Math.max(deepest, peakDepth[i]);
    });
    return { hectares: (cells * this.city.grid.cellMetres ** 2) / 10_000, deepest };
  }

  /** Pipes being asked to carry at least all they can, by edge id. */
  fullPipes(which: Layer): string[] {
    const { nodes } = this.runs[which].state;
    const index = new Map(this.city.nodes.map((node, i) => [node.id, i]));
    return this.city.edges.filter((edge) => nodes[index.get(edge.from)!].load >= 1).map((edge) => edge.id);
  }
}
