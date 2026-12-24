import { describe, expect, it } from "vitest";
import { rainAt, SCENARIOS, score, sitesFor, TILE_SITES, type ScenarioId } from "../src/sim/game";
import { BUDGET, COIN, INTERVENTION_INFO, patchCells, toggleIntervention } from "../src/sim/interventions";
import { advise } from "../src/sim/notes";
import { Session } from "../src/sim/session";
import type { Intervention, InterventionKind } from "../src/sim/types";
import { loadCity } from "../src/sim/ward";

const city = loadCity();
const work = (kind: InterventionKind, target: string): Intervention => ({
  kind,
  target,
  cost: INTERVENTION_INFO[kind].cost,
});
const TANKS = ["M05", "M06", "M07"].map((id) => work("tank", id));

/** Plays a whole storm, clearing every clogged drain if asked. */
function play(session: Session, clear: boolean) {
  session.reset();
  session.playing = true;
  while (!session.done) {
    session.tick();
    for (const event of session.takeAlerts()) if (clear) session.dispatch(event.nodeId);
  }
  return session.snapshot();
}

describe("build sites", () => {
  it("can all be built on, and rain gardens never overlap", () => {
    for (const kind of Object.keys(INTERVENTION_INFO) as InterventionKind[]) {
      for (const target of sitesFor(kind)) expect(toggleIntervention(city, [], kind, target).ok).toBe(true);
    }
    const cells = TILE_SITES.flatMap((t) => patchCells(city, Number(t)));
    expect(new Set(cells).size).toBe(cells.length);
  });
});

describe("a round", () => {
  it("is dry until it starts and after it ends", () => {
    const session = new Session();
    expect(session.rainNow).toBe(0);
    expect(rainAt(SCENARIOS["ward-a"].peak, 3600)).toBe(0);
    expect(rainAt(SCENARIOS["ward-a"].peak, 30 * 60)).toBe(65);
  });

  it("gives no stars for doing nothing", () => {
    const data = play(new Session(), false);
    expect(data.baselineVolume).toBeGreaterThan(5000);
    expect(data.volume).toBeCloseTo(data.baselineVolume, 3);
    expect(score(data, "ward-a").stars).toBe(0);
  });

  it("floods less when clogged drains are cleared, at no cost", () => {
    const left = play(new Session(), false);
    const cleared = play(new Session(), true);
    expect(cleared.budgetRemaining).toBe(BUDGET);
    expect(Object.values(cleared.blockages).every((b) => b === 0)).toBe(true);
    expect(cleared.volume).toBeLessThan(left.volume);
  });

  it.each(["ward-a", "ward-b"] as ScenarioId[])("lets a good plan earn three stars in %s", (id) => {
    const session = new Session();
    session.reset(id);
    session.setWorks(TILE_SITES.map((t) => work("bioswale", t)));
    const data = play(session, true);
    expect(data.budgetRemaining).toBeGreaterThanOrEqual(0);
    expect(score(data, id).stars).toBe(3);
  });

  it("backs the pipe readout: in the big storm, pipes help far less than rain gardens", () => {
    const run = (works: Intervention[]) => {
      const session = new Session();
      session.reset("ward-b");
      session.setWorks(works);
      session.playing = true;
      let belowWasFull = false;
      while (!session.done) {
        session.tick();
        for (const event of session.takeAlerts()) session.dispatch(event.nodeId);
        if (session.state.time === 45 * 60) belowWasFull = session.fullPipes("live").includes("M08-M09");
      }
      return { cut: score(session.snapshot(), "ward-b").cutPct, belowWasFull };
    };
    // Four coins each.
    const pipes = run([work("culvert", "M05-M06"), work("culvert", "M07-M08")]);
    const gardens = run(TILE_SITES.slice(0, 4).map((t) => work("bioswale", t)));
    expect(pipes.belowWasFull).toBe(true);
    expect(pipes.cut).toBeLessThan(gardens.cut / 2);
  });

  it("advises only work that is affordable and actually helps", () => {
    const advice = advise(city, "ward-a", [], BUDGET)!;
    expect(advice.extraPct).toBeGreaterThan(0);
    expect(advise(city, "ward-a", TANKS, COIN / 2)).toBeNull();
  }, 90_000);
});
