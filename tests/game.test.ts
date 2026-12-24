import { describe, expect, it } from "vitest";
import { rainAt, SCENARIOS, score, sitesFor, TILE_SITES } from "../src/sim/game";
import { BUDGET, CREW_COST, INTERVENTION_INFO, patchCells, toggleIntervention } from "../src/sim/interventions";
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
const TANKS = ["M05", "M06", "M07", "M03"].map((id) => work("tank", id));

/** Plays a whole storm, sending a crew to every silt alert if asked. */
function play(session: Session, crews: boolean) {
  session.reset();
  session.playing = true;
  while (!session.done) {
    session.tick();
    for (const event of session.takeAlerts()) if (crews) expect(session.dispatch(event.nodeId)).toBeNull();
  }
  return session.snapshot();
}

describe("build sites", () => {
  it("can all be built on, and surface sites never overlap", () => {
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

  it("scores doing nothing as F", () => {
    const data = play(new Session(), false);
    expect(data.baselineVolume).toBeGreaterThan(5000);
    expect(data.volume).toBeCloseTo(data.baselineVolume, 3);
    expect(score(data, []).grade).toBe("F");
  });

  it("charges for crews, clears the silt and floods less for it", () => {
    const left = play(new Session(), false);
    const sent = play(new Session(), true);
    expect(sent.budgetRemaining).toBe(BUDGET - 2 * CREW_COST);
    expect(Object.values(sent.blockages).every((b) => b === 0)).toBe(true);
    expect(sent.volume).toBeLessThan(left.volume);
  });

  it("rewards a good plan with a top grade within budget", () => {
    const session = new Session();
    session.setWorks(TANKS);
    const data = play(session, true);
    expect(data.budgetRemaining).toBe(0);
    expect(["S", "A"]).toContain(score(data, TANKS).grade);
  });

  it("advises only work that is affordable and actually helps", () => {
    const advice = advise(city, "ward-a", [], BUDGET)!;
    expect(advice.extraPct).toBeGreaterThan(0);
    expect(advise(city, "ward-a", TANKS, 0)).toBeNull();
  }, 90_000);
});
