"use client";

import { TriangleAlert } from "lucide-react";
import { STORM_SECONDS } from "@/sim/game";
import { CREW_COST } from "@/sim/interventions";
import type { Snapshot } from "@/sim/session";
import type { DrainNode } from "@/sim/types";
import { count, money } from "./format";

function Readout({ label, value, colour }: { label: string; value: string; colour: string }) {
  return (
    <div className="min-w-0 flex-1 text-center sm:min-w-24">
      <div className="text-[10px] text-slate-400 uppercase">{label}</div>
      <div className={`text-lg font-bold tabular-nums ${colour}`}>{value}</div>
    </div>
  );
}

export function StormHud({
  data,
  speed,
  title,
  onSpeed,
}: {
  data: Snapshot;
  speed: number;
  title: string;
  onSpeed: (speed: number) => void;
}) {
  const seconds = Math.min(60, Math.floor(data.timeSeconds / 60));
  return (
    <section className="glass pointer-events-auto w-full max-w-md p-3" aria-label="Storm readout">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <b className="text-white">{title}</b>
        <span className="tabular-nums">{seconds}s / 60s</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-cyan-400" style={{ width: `${(100 * data.timeSeconds) / STORM_SECONDS}%` }} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <Readout label="Rain mm/hr" value={String(Math.round(data.rain))} colour="text-cyan-300" />
        <Readout
          label="Flooded area"
          value={`${data.floodedAreaPct.toFixed(1)}%`}
          colour={data.floodedAreaPct > 1 ? "text-rose-400" : "text-emerald-400"}
        />
        <Readout
          label="Peak L/s"
          value={count(data.peakOverflowLps)}
          colour={data.peakOverflowLps > 1000 ? "text-rose-400" : "text-emerald-400"}
        />
        <div className="flex shrink-0 overflow-hidden rounded-lg border border-white/10 text-xs" role="group" aria-label="Speed">
          {[1, 2].map((s) => (
            <button
              key={s}
              aria-pressed={speed === s}
              onClick={() => onSpeed(s)}
              className={`cursor-pointer px-2 py-1 ${speed === s ? "bg-cyan-500 font-bold text-slate-950" : "text-slate-300"}`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** One alert per choked drain, with the crew button right on it. */
export function SiltToasts({
  data,
  nodes,
  onDispatch,
}: {
  data: Snapshot;
  nodes: DrainNode[];
  onDispatch: (nodeId: string) => void;
}) {
  return (
    <div className="flex w-full max-w-sm flex-col gap-2" aria-live="assertive">
      {nodes
        .filter((n) => data.blockages[n.id] > 0)
        .map((node) => (
          <div key={node.id} className="toast glass pointer-events-auto flex items-center gap-3 border-amber-400/50 p-2.5">
            <TriangleAlert size={20} className="shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1 text-xs">
              <b className="block text-amber-300">
                Culvert {node.id} choked {Math.round(data.blockages[node.id] * 100)}% with silt!
              </b>
              <span className="text-slate-300">{node.name}</span>
            </div>
            <button
              className="shrink-0 cursor-pointer rounded-lg bg-amber-400 px-2 py-1.5 text-xs font-bold text-slate-950 disabled:cursor-default disabled:opacity-40"
              disabled={data.budgetRemaining < CREW_COST}
              onClick={() => onDispatch(node.id)}
            >
              Dispatch Crew · {money(CREW_COST)}
            </button>
          </div>
        ))}
    </div>
  );
}
