import { describe, expect, it } from "vitest";
import { AccessMap, PASSABLE_DEPTH } from "../src/sim/access";
import { buildModel, createState, floodedVolume, step } from "../src/sim/hydrology";
import { BUDGET, lifelineCells, spent, toggleIntervention } from "../src/sim/interventions";
import { runPlan } from "../src/sim/optimizer";
import { JULY_2005, Session } from "../src/sim/session";
import type { Blockages, Intervention } from "../src/sim/types";
import { cellIndex, loadCity } from "../src/sim/ward";

const city = loadCity();
/** Same silt as the guided demo. */
const SILT: Blockages = { M06: 0.85, M05: 0.8, M04: 0.7, M07: 0.6, M03: 0.5, M08: 0.5, M16: 0.4 };
const LIFELINE = ["M05", "M06", "M07"];

function storm(rain: number, works: Intervention[] = [], silt: Blockages = {}, steps = 900) {
  const model = buildModel(city, works, silt);
  const state = createState(city);
  for (let i = 0; i < steps; i++) step(model, state, rain);
  return { model, state, volume: floodedVolume(model, state) };
}

function balanceError({ state }: ReturnType<typeof storm>): number {
  const area = city.grid.cellMetres ** 2;
  const held =
    state.waterDepth.reduce((s, d) => s + d * area, 0) +
    state.nodes.reduce((s, n) => s + n.stored, 0) +
    state.tankStored.reduce((s, v) => s + v, 0);
  const { runoff, infiltrated, discharged } = state.volumes;
  return Math.abs(runoff - infiltrated - discharged - held) / runoff;
}

const work = (kind: Intervention["kind"], target: string): Intervention => ({
  kind,
  target,
  cost: 1,
});
/** A ponding, non-railway tile beside St Xavier's Ground. */
const HOLLOW = (() => {
  const node = city.nodes.find((n) => n.id === "M06")!;
  return String(cellIndex(node.x, node.z));
})();

describe("Hindmata", () => {
  it("has drains that all reach an outfall", () => {
    const outfalls = new Set(city.nodes.filter((n) => n.isOutfall).map((n) => n.id));
    for (const node of city.nodes) {
      let id = node.id;
      for (let hops = 0; !outfalls.has(id) && hops < city.nodes.length; hops++) {
        id = city.edges.find((e) => e.from === id)!.to;
      }
      expect(outfalls.has(id)).toBe(true);
    }
  });

  it("is deepest where the flood reports say it is", () => {
    const { state } = storm(100, [], {}, 1800);
    const deepest = city.cells[state.waterDepth.indexOf(Math.max(...state.waterDepth))];
    const m06 = city.nodes.find((n) => n.id === "M06")!;
    expect(Math.hypot(deepest.x - m06.x, deepest.z - m06.z)).toBeLessThan(6);
    // Reports put the water at about four feet.
    expect(state.waterDepth[cellIndex(deepest.x, deepest.z)]).toBeGreaterThan(0.8);
  });
});

describe("hydrology", () => {
  it("conserves water and never goes negative or NaN under an extreme storm", () => {
    const works = [
      work("tank", "M06"),
      work("bioswale", HOLLOW),
      work("culvert", "M05-M06"),
      work("lifeline", "M06"),
    ];
    const run = storm(200, works, SILT, 1800);
    for (const depth of run.state.waterDepth) {
      expect(Number.isFinite(depth)).toBe(true);
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(balanceError(run)).toBeLessThan(0.002);
  });

  it("drains after the rain stops and still balances", () => {
    const run = storm(60, [work("tank", "M06")]);
    const before = run.volume;
    for (let i = 0; i < 3600; i++) step(run.model, run.state, 0);
    expect(floodedVolume(run.model, run.state)).toBeLessThan(before * 0.6);
    expect(balanceError(run)).toBeLessThan(0.002);
  });

  it("floods more as rain gets heavier", () => {
    const [light, monsoon, burst] = [15, 50, 190].map((r) => storm(r).volume);
    expect(light).toBeLessThan(monsoon * 0.2);
    expect(burst).toBeGreaterThan(monsoon * 2);
  });

  it("floods more when drains are choked", () => {
    expect(storm(50, [], SILT).volume).toBeGreaterThan(storm(50).volume * 1.1);
  });

  it.each([
    ["tank", "M06"],
    ["culvert", "M09-OUT"],
    ["bioswale", HOLLOW],
    ["pavement", HOLLOW],
  ] as const)("%s reduces flooding", (kind, target) => {
    // Pipes only matter once they run full, so test in the 2005 hour.
    expect(storm(190, [work(kind, target)]).volume).toBeLessThan(storm(190).volume);
  });

  it("raised roads let ambulances pass but drain nothing", () => {
    const works = LIFELINE.map((id) => work("lifeline", id));
    expect(storm(70, works).volume).toBeCloseTo(storm(70).volume, 6);
  });
});

describe("route to KEM Hospital", () => {
  const map = new AccessMap(city);

  it("never crosses deep water unless the road is raised", () => {
    const { state } = storm(190, [], {}, 1800);
    expect(map.route(state.waterDepth)).toBeNull();
    const raised = new Uint8Array(city.cells.length);
    for (const id of LIFELINE) for (const c of lifelineCells(city, id)) raised[c] = 1;
    const route = map.route(state.waterDepth, raised)!;
    expect(route.metres).toBeCloseTo(map.dry.metres, 3);
  });

  it("detours around a flooded street when there is another way", () => {
    const depth = new Float32Array(city.cells.length);
    const mid = map.dry.points[Math.floor(map.dry.points.length / 2)];
    const c = cellIndex(Math.floor(mid[0] / 20 + 40), Math.floor(mid[1] / 20 + 40));
    depth[c] = PASSABLE_DEPTH + 0.1;
    const route = map.route(depth);
    expect(route).not.toBeNull();
    expect(route!.metres).toBeGreaterThan(map.dry.metres);
  });
});

describe("budget", () => {
  it("refuses overspend and refunds on removal", () => {
    let list: Intervention[] = [];
    for (const node of city.nodes) {
      const result = toggleIntervention(city, list, "tank", node.id);
      if (result.ok) list = result.list;
    }
    expect(spent(list)).toBeLessThanOrEqual(BUDGET);
    expect(list).toHaveLength(3);
    const removed = toggleIntervention(city, list, "tank", list[0].target);
    expect(removed.ok && removed.list).toHaveLength(2);
  });
});

describe("desilting optimizer", () => {
  it("ranks by flood volume saved and reports the combined effect", () => {
    const plan = runPlan(city, [], SILT, 190);
    const saved = plan.items.map((i) => i.volumeSaved);
    expect(saved).toEqual([...saved].sort((a, b) => b - a));
    expect(plan.clearedVolume).toBeLessThan(plan.baselineVolume);
    expect(plan.reductionPct).toBeGreaterThan(5);
  });
});

describe("26 July 2005", () => {
  it("adds up to the Santacruz record", () => {
    // 481.2 mm fell in the four hours to 18:30.
    expect(JULY_2005.firstHour + JULY_2005.after * (JULY_2005.hours - 1)).toBeCloseTo(481.2, 0);
  });

  it("cuts the hospital off when nothing is done, and raised roads keep it open", () => {
    const session = new Session();
    session.configure({ storm: "july2005" });
    session.setBlockages(SILT);
    session.setWorks(LIFELINE.map((id) => work("lifeline", id)));
    session.reset();
    for (let i = 0; i < 1800; i++) session.tick();
    const snap = session.snapshot();
    expect(snap.timeSeconds).toBe(3600);
    expect(snap.before.timeSeconds).toBe(3600);
    expect(snap.before.access.cutAt).toBeLessThan(15 * 60);
    expect(snap.before.access.cutSeconds).toBeGreaterThan(40 * 60);
    expect(snap.access.cutAt).toBeNull();
    expect(snap.vehiclesStranded).toBeLessThan(snap.before.vehiclesStranded);
    expect(session.layer("before").works).toHaveLength(0);
    expect(session.layer("before").blockages.M06).toBe(0.85);
  });

  it("holds the storm clock where it is told to", () => {
    const session = new Session();
    session.configure({ storm: "july2005", holdAt: 600 });
    for (let i = 0; i < 300; i++) session.advance(0.1);
    expect(session.snapshot().timeSeconds).toBe(600);
  });
});
