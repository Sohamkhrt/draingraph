"use client";

import { ArrowRight, Map, RotateCcw } from "lucide-react";
import { greenShare, score, type Scenario } from "@/sim/game";
import { INTERVENTION_INFO } from "@/sim/interventions";
import type { Advice } from "@/sim/notes";
import type { Snapshot } from "@/sim/session";
import { count, money } from "./format";

const GRADE_COLOUR = { S: "#22d3ee", A: "#10b981", B: "#84cc16", C: "#f59e0b", F: "#f43f5e" };

/** `undefined` while the storm is being replayed. */
function engineerNote(data: Snapshot, advice: Advice | null | undefined): string {
  const works = data.interventions;
  const praise = !works.length
    ? "Nothing was built, so the whole storm went to the street."
    : greenShare(works) >= 0.5
      ? "Good sponge-city mix: the ground is doing some of the drains’ work."
      : works.some((w) => w.kind === "tank")
        ? "Detention storage is taking the surge off the trunk line."
        : "Extra pipe capacity is moving water out faster.";
  if (advice === undefined) return `${praise} Testing one more option…`;
  const missed = Object.values(data.blockages).some((b) => b > 0)
    ? " Send crews to the silt alerts next time."
    : "";
  if (!advice) return `${praise}${missed || " To do better, try moving a work to a different site."}`;
  const name = INTERVENTION_INFO[advice.work.kind].short.toLowerCase();
  return `${praise} Adding a ${name} ${advice.place} (${money(advice.work.cost)}) would have cut the flood peak about another ${advice.extraPct}%.${missed}`;
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-3">
      <div className="text-[10px] text-slate-400 uppercase">{label}</div>
      <div className="text-xl font-bold text-white tabular-nums">{value}</div>
      <div className="text-[11px] text-slate-400 tabular-nums">{sub}</div>
    </div>
  );
}

export function Scorecard({
  data,
  scenario,
  advice,
  onRetry,
  onNext,
  onInspect,
}: {
  data: Snapshot;
  scenario: Scenario;
  advice: Advice | null | undefined;
  onRetry: () => void;
  onNext: () => void;
  onInspect: () => void;
}) {
  const result = score(data, data.interventions);
  const colour = GRADE_COLOUR[result.grade];
  return (
    <section
      className="card-in glass pointer-events-auto max-h-full w-full max-w-md overflow-y-auto p-5"
      aria-label="Resilience scorecard"
    >
      <div className="flex items-center gap-4">
        <div
          className="grid size-20 shrink-0 place-items-center rounded-2xl border-2 text-5xl font-black"
          style={{ color: colour, borderColor: colour, boxShadow: `0 0 32px ${colour}55` }}
          aria-label={`Grade ${result.grade}`}
        >
          {result.grade}
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-white">Resilience Scorecard</h2>
          <p className="text-xs text-slate-400">{scenario.name}</p>
          <p className="text-sm text-slate-200 tabular-nums">{result.points} / 100 points</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat
          label="Flood reduction"
          value={`${result.reductionPct}%`}
          sub={`${count(data.baselineVolume)} → ${count(data.volume)} m³ peak`}
        />
        <Stat label="Damage prevented" value={money(result.prevented)} sub={`this storm, of ${money(data.baselineDamage)}`} />
        <Stat
          label="Spent"
          value={money(data.spent)}
          sub={data.spent ? `₹${result.efficiency.toFixed(2)} saved per ₹1` : "nothing built"}
        />
        <Stat label="Eco bonus" value={`+${result.ecoPoints}`} sub={`${Math.round(100 * greenShare(data.interventions))}% on green works`} />
      </div>
      <p className="mt-3 rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3 text-xs text-slate-100">
        <b className="text-cyan-300">Engineer’s Note. </b>
        {engineerNote(data, advice)}
      </p>
      {data.baselineCutSeconds > 0 && (
        <p className="mt-2 text-xs text-slate-300">
          Ambulance route to KEM Hospital: cut for{" "}
          <b className="tabular-nums">{Math.round(data.hospitalCutSeconds / 60)} min</b> with your plan,{" "}
          <span className="tabular-nums">{Math.round(data.baselineCutSeconds / 60)} min</span> with ₹0 spent.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={onRetry} autoFocus>
          <RotateCcw size={15} /> Retry &amp; Optimize
        </button>
        <button className="chip flex items-center gap-1.5 px-3 py-2 text-xs" onClick={onNext}>
          {scenario.id === "ward-a" ? "Next Scenario (95 mm/hr)" : "Back to Ward A"} <ArrowRight size={14} />
        </button>
        <button className="chip flex items-center gap-1.5 px-3 py-2 text-xs" onClick={onInspect}>
          <Map size={14} /> Inspect 3D Map
        </button>
      </div>
      <p className="mt-3 text-[10px] text-slate-500">Simulated storm. Costs and damage are planning-grade estimates.</p>
    </section>
  );
}
