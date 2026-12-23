import { describe, expect, it } from "vitest";
import { BUDGET, patchCells, spent } from "../src/sim/interventions";
import { forecastVolume } from "../src/sim/optimizer";
import { recommendWorks, type BudgetPlan } from "../src/sim/recommender";
import type { Intervention } from "../src/sim/types";
import { loadCity } from "../src/sim/ward";

const city = loadCity();

function recommend(existing: Intervention[], rain: number): BudgetPlan {
  const job = recommendWorks(city, existing, {}, rain);
  let last = 0;
  for (;;) {
    const next = job.next();
    if (next.done) return next.value;
    expect(next.value).toBeGreaterThanOrEqual(last);
    last = next.value;
  }
}

describe("budget planner", () => {
  it("keeps the hospital reachable, stays within budget and matches a fresh run", { timeout: 90_000 }, () => {
    const tank: Intervention = { kind: "tank", target: "M05", cost: 35_00_00_000 };
    const plan = recommend([tank], 190);
    const works = [tank, ...plan.works.map((w) => w.work)];
    expect(plan.works[0].lifeline).toBe(true);
    expect(plan.cutBefore).toBeGreaterThan(20);
    expect(plan.cutAfter).toBe(0);
    expect(spent(works)).toBeLessThanOrEqual(BUDGET);
    expect(plan.damageAfter).toBeLessThan(plan.damageBefore);
    expect(forecastVolume(city, works, {}, 190)).toBeCloseTo(plan.volumeAfter, 3);
    const saved = plan.works.reduce((s, w) => s + w.damageSaved, 0);
    expect(saved).toBeCloseTo(plan.damageBefore - plan.damageAfter, -1);
    for (const { work } of plan.works) {
      if (work.kind !== "bioswale") continue;
      const surfaces = patchCells(city, Number(work.target)).map((i) => city.cells[i].surface);
      expect(surfaces).not.toContain("road");
    }
  });

  it("recommends nothing when the storm does no damage", () => {
    expect(recommend([], 5).works).toHaveLength(0);
  });
});
