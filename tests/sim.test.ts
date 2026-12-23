import { describe, expect, it } from "vitest";
import { cellIndex, generateCity } from "../src/sim/cityGenerator";
import { buildModel, createState, floodedVolume, step } from "../src/sim/hydrology";
import { BUDGET, spent, toggleIntervention } from "../src/sim/interventions";
import { runPlan } from "../src/sim/optimizer";
import { Session } from "../src/sim/session";
import type { Blockages, Intervention } from "../src/sim/types";

const city = generateCity();
const SILT: Blockages = { M08: 0.8, M14: 0.5, M13: 0.9, M05: 0.7 };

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

describe("city", () => {
  it("has a connected drainage tree that reaches the outfall", () => {
    expect(city.nodes.length).toBeGreaterThanOrEqual(16);
    expect(city.nodes.length).toBeLessThanOrEqual(20);
    for (const node of city.nodes) {
      let id = node.id;
      for (let hops = 0; id !== "OUT" && hops < city.nodes.length; hops++) {
        id = city.edges.find((e) => e.from === id)!.to;
      }
      expect(id).toBe("OUT");
      expect(city.cells[cellIndex(node.x, node.z)].surface).toBe("road");
    }
  });
});

describe("hydrology", () => {
  it("conserves water and never goes negative or NaN under an extreme storm", () => {
    const works = [
      work("tank", "M08"),
      work("bioswale", String(cellIndex(36, 33))),
      work("culvert", "M08-M14"),
    ];
    const run = storm(120, works, SILT, 1800);
    for (const depth of run.state.waterDepth) {
      expect(Number.isFinite(depth)).toBe(true);
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(balanceError(run)).toBeLessThan(0.002);
  });

  it("drains after the rain stops and still balances", () => {
    const run = storm(90, [work("tank", "M08")]);
    const before = run.volume;
    for (let i = 0; i < 2700; i++) step(run.model, run.state, 0);
    expect(floodedVolume(run.model, run.state)).toBeLessThan(before * 0.5);
    expect(balanceError(run)).toBeLessThan(0.002);
  });

  it("floods more as rain gets heavier", () => {
    const [light, monsoon, burst] = [20, 50, 90].map((r) => storm(r).volume);
    expect(light).toBeLessThan(500);
    expect(monsoon).toBeGreaterThan(2000);
    expect(burst).toBeGreaterThan(monsoon * 2);
  });

  it("floods more when drains are choked", () => {
    expect(storm(50, [], SILT).volume).toBeGreaterThan(storm(50).volume * 1.5);
  });

  it.each([
    ["tank", "M08"],
    ["culvert", "M08-M14"],
    ["bioswale", String(cellIndex(36, 33))],
    ["pavement", String(cellIndex(38, 33))],
  ] as const)("%s reduces flooding", (kind, target) => {
    const silt = { M08: 0.6 };
    expect(storm(70, [work(kind, target)], silt).volume).toBeLessThan(
      storm(70, [], silt).volume,
    );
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
    expect(list).toHaveLength(5);
    const removed = toggleIntervention(city, list, "tank", list[0].target);
    expect(removed.ok && removed.list).toHaveLength(4);
  });
});

describe("desilting optimizer", () => {
  it("ranks by flood volume saved and reports the combined effect", () => {
    const plan = runPlan(city, [], SILT, 50);
    expect(plan.items[0].nodeId).toBe("M08");
    const saved = plan.items.map((i) => i.volumeSaved);
    expect(saved).toEqual([...saved].sort((a, b) => b - a));
    expect(plan.clearedVolume).toBeLessThan(plan.baselineVolume);
    expect(plan.reductionPct).toBeGreaterThan(20);
  });
});

describe("before / after session", () => {
  it("keeps the do-nothing run silted while the live run improves", () => {
    const session = new Session();
    session.configure({ rain: 90, holdAt: 1200 });
    session.setBlockages(SILT);
    session.desilt(["M08", "M14"]);
    session.toggleWork("tank", "M08");
    session.reset();
    for (let i = 0; i < 1000; i++) session.advance(0.1);
    const snap = session.snapshot();
    expect(snap.timeSeconds).toBe(1200);
    expect(snap.before.timeSeconds).toBe(1200);
    expect(snap.floodedVolume).toBeLessThan(snap.before.floodedVolume);
    expect(snap.damagePrevented).toBeGreaterThan(0);
    expect(session.layer("before").works).toHaveLength(0);
    expect(session.layer("before").blockages.M08).toBe(0.8);
  });
});
