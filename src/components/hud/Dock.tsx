"use client";

import { Box, Container, Grid2x2, Play, Sprout, Trash2, Undo2 } from "lucide-react";
import { INTERVENTION_INFO } from "@/sim/interventions";
import type { InterventionKind } from "@/sim/types";
import { money } from "./format";

export const TOOLS: { kind: InterventionKind; icon: typeof Box }[] = [
  { kind: "pavement", icon: Grid2x2 },
  { kind: "bioswale", icon: Sprout },
  { kind: "tank", icon: Container },
  { kind: "culvert", icon: Box },
];

export function Dock({
  tool,
  budget,
  canUndo,
  canClear,
  hint,
  onTool,
  onUndo,
  onClear,
  onRun,
}: {
  tool: InterventionKind;
  budget: number;
  canUndo: boolean;
  canClear: boolean;
  hint: string;
  onTool: (kind: InterventionKind) => void;
  onUndo: () => void;
  onClear: () => void;
  onRun: () => void;
}) {
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <p role="status" className="glass max-w-full px-3 py-1 text-center text-xs text-slate-200">
        {hint}
      </p>
      <div className="flex w-full flex-wrap items-stretch justify-center gap-2">
        <nav className="glass pointer-events-auto flex gap-1 p-1.5" aria-label="Interventions">
          {TOOLS.map(({ kind, icon: Icon }) => {
            const info = INTERVENTION_INFO[kind];
            const on = tool === kind;
            return (
              <button
                key={kind}
                aria-pressed={on}
                onClick={() => onTool(kind)}
                title={info.label}
                className={`flex w-[5.1rem] cursor-pointer sm:w-[5.4rem] flex-col items-center gap-0.5 rounded-xl px-1 py-2 transition ${
                  on
                    ? `bg-white/10 ring-2 ${info.green ? "shadow-[0_0_18px_#10b98180] ring-emerald-400" : "shadow-[0_0_18px_#06b6d480] ring-cyan-400"}`
                    : "hover:bg-white/10"
                } ${info.cost > budget ? "opacity-45" : ""}`}
              >
                <Icon size={20} className={info.green ? "text-emerald-400" : "text-cyan-400"} />
                <span className="text-[11px] font-semibold text-white">{info.short}</span>
                <span className="text-xs text-slate-200 tabular-nums">{money(info.cost)}</span>
                <span className="text-[9px] text-slate-400">{info.stat}</span>
              </button>
            );
          })}
        </nav>
        <div className="glass pointer-events-auto flex items-center gap-1 p-1.5">
          <button className="icon-btn" onClick={onUndo} disabled={!canUndo} aria-label="Undo" title="Undo">
            <Undo2 size={18} />
          </button>
          <button className="icon-btn" onClick={onClear} disabled={!canClear} aria-label="Clear all" title="Clear all">
            <Trash2 size={18} />
          </button>
          <button className="btn-primary ml-1 whitespace-nowrap" onClick={onRun}>
            <Play size={16} fill="currentColor" /> Run Storm (60s)
          </button>
        </div>
      </div>
    </div>
  );
}
