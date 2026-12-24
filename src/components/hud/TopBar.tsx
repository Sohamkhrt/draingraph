"use client";

import { Volume2, VolumeX } from "lucide-react";
import { SCENARIOS, type ScenarioId } from "@/sim/game";
import { BUDGET } from "@/sim/interventions";
import { crore } from "./format";

export type Phase = "briefing" | "build" | "storm" | "results";

const STEPS: [string, Phase][] = [
  ["Plan", "build"],
  ["Storm", "storm"],
  ["Results", "results"],
];

export function TopBar({
  phase,
  scenarioId,
  budget,
  sound,
  onScenario,
  onSound,
}: {
  phase: Phase;
  scenarioId: ScenarioId;
  budget: number;
  sound: boolean;
  onScenario: (id: ScenarioId) => void;
  onSound: () => void;
}) {
  return (
    <header className="glass pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1.5 px-2 py-1.5 sm:gap-x-4 sm:px-4 sm:py-2">
      <ol className="flex items-center gap-1 text-[11px] font-semibold tracking-wide uppercase" aria-label="Game phase">
        {STEPS.map(([label, id], i) => (
          <li
            key={id}
            aria-current={phase === id ? "step" : undefined}
            className={`rounded-full px-2 py-1 ${phase === id ? "bg-cyan-500 text-slate-950" : "text-slate-400"}`}
          >
            {i + 1}. <span className={phase === id ? "" : "max-sm:hidden"}>{label}</span>
          </li>
        ))}
      </ol>
      <select
        aria-label="Scenario"
        className="max-w-40 cursor-pointer rounded-lg border border-white/10 bg-slate-900 px-2 py-1 sm:max-w-none text-xs text-slate-100 disabled:cursor-default disabled:opacity-60"
        value={scenarioId}
        disabled={phase === "storm"}
        onChange={(e) => onScenario(e.target.value as ScenarioId)}
      >
        {Object.values(SCENARIOS).map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <div className="w-28 sm:w-32" aria-label={`Budget remaining ${crore(budget)}`}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[10px] text-slate-400 uppercase">Budget</span>
          <b className="text-sm text-white tabular-nums">{crore(budget)}</b>
        </div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-500"
            style={{ width: `${(100 * budget) / BUDGET}%` }}
          />
        </div>
      </div>
      <button className="icon-btn" onClick={onSound} aria-pressed={sound} aria-label="Sound">
        {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
    </header>
  );
}
