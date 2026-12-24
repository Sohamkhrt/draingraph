import { describe, expect, it } from "vitest";
import { blockCells, blocks, HOLDS_UP_TO, PHASES, proposal, rainAt, RESULTS, STORMS } from "../src/sim/concept";
import { buildModel, createState, step } from "../src/sim/hydrology";
import { Session, type Layer } from "../src/sim/session";
import { loadCity } from "../src/sim/ward";

const city = loadCity();

/** Street hectares more than ankle deep for any set of works. */
function flooded(peak: number, share: number) {
  const model = buildModel(city, proposal(city, share), {});
  const state = createState(city);
  while (state.time < 3600) step(model, state, rainAt(peak, state.time));
  return city.cells.filter((c, i) => c.surface === "road" && state.peakDepth[i] > 0.15).length * 0.04;
}

describe("sponge blocks", () => {
  it("never overlap and stay off the railway", () => {
    const cells = blocks(city).flatMap(blockCells);
    expect(new Set(cells).size).toBe(cells.length);
    expect(cells.every((c) => city.cells[c].surface !== "rail")).toBe(true);
    expect(blocks(city)).toHaveLength(219);
  });
});

describe("the numbers on screen", () => {
  it.each(STORMS.map((s) => s.peak))("match the simulation at %i mm/hr", (peak) => {
    const session = new Session();
    session.reset(peak);
    while (!session.done) session.tick();
    for (const layer of ["old", "today", "new"] as Layer[]) {
      expect(session.flooded(layer).hectares).toBeCloseTo(RESULTS[peak][layer], 2);
    }
    PHASES.forEach((phase, i) => expect(flooded(peak, phase.share)).toBeCloseTo(RESULTS[peak].phases[i], 2));
  }, 120_000);

  it("leaves no street ankle deep up to the size claimed", () => {
    expect(flooded(HOLDS_UP_TO, 1)).toBe(0);
    expect(flooded(HOLDS_UP_TO + 10, 1)).toBeGreaterThan(0);
  }, 60_000);
});
