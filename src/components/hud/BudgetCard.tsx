"use client";

import { Lightbulb, X } from "lucide-react";
import { INTERVENTION_INFO } from "@/sim/interventions";
import type { BudgetPlan } from "@/sim/recommender";
import { rupees } from "./format";
import { ProgressBar } from "./ProgressBar";

export function BudgetCard({
  plan,
  progress,
  onBuild,
  onClose,
}: {
  plan: BudgetPlan | null;
  progress: number;
  onBuild: () => void;
  onClose: () => void;
}) {
  return (
    <section
      className="panel pointer-events-auto max-h-[60vh] w-full overflow-y-auto p-3 text-xs"
      aria-label="Suggested plan"
    >
      <header className="flex items-center justify-between text-sm font-bold text-white">
        <span className="flex items-center gap-2">
          <Lightbulb size={15} className="text-amber-300" /> Suggested plan
        </span>
        <button onClick={onClose} aria-label="Close suggested plan">
          <X size={14} />
        </button>
      </header>
      {!plan ? (
        <ProgressBar label="Testing works against the storm" value={progress} />
      ) : plan.works.length === 0 ? (
        <p className="mt-2 text-slate-300">
          {plan.damageBefore < 1_00_000
            ? `No damaging floods at ${plan.rainMmHr} mm/hr, so nothing is worth building. Try a heavier storm.`
            : "Nothing affordable cuts the damage further. Remove a work to free up budget."}
        </p>
      ) : (
        <>
          <p className="mt-1 text-[11px] text-slate-400">
            Keeps the ambulance route open first, then prevents the most damage per rupee. 1 hour storm
            at {plan.rainMmHr} mm/hr.
          </p>
          <p className="mt-2 text-slate-200">
            {plan.cutBefore > 0 && (
              <>
                Hospital cut off {plan.cutBefore} → <b>{plan.cutAfter} min</b>.{" "}
              </>
            )}
            Damage {rupees(plan.damageBefore)} → <b>{rupees(plan.damageAfter)}</b>. Cost{" "}
            {rupees(plan.cost)}.
          </p>
          <button className="chip chip-on mt-2 w-full" onClick={onBuild}>
            Build and compare
          </button>
          <ol className="mt-2 space-y-1">
            {plan.works.map(({ work, place, damageSaved, lifeline }) => (
              <li key={`${work.kind}-${work.target}`} className="rounded-md bg-white/5 px-2 py-1">
                <div className="flex justify-between gap-2 text-white">
                  <b>{INTERVENTION_INFO[work.kind].label.split(" /")[0]}</b>
                  <span className="whitespace-nowrap">{rupees(work.cost)}</span>
                </div>
                <div className="flex justify-between gap-2 text-[11px] text-slate-400">
                  <span>{place}</span>
                  <span className="whitespace-nowrap text-emerald-300">
                    {lifeline ? "keeps route open" : `saves ${rupees(damageSaved)}`}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
