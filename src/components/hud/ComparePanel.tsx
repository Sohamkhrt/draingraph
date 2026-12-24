"use client";

import { RotateCcw, X } from "lucide-react";
import type { Snapshot, Storm } from "@/sim/session";
import { litres, minutes, rupees, stormClock } from "./format";

/** Dividing line and side labels for the split view. Upright phones stack the two halves. */
export function CompareLabels({ plan = "Your plan" }: { plan?: string }) {
  const label = "panel absolute px-3 py-1 text-xs font-bold whitespace-nowrap";
  return (
    <div className="absolute inset-0">
      <div className="absolute bg-white/90 shadow-lg landscape:inset-y-0 landscape:left-1/2 landscape:-ml-px landscape:w-0.5 portrait:inset-x-0 portrait:top-1/2 portrait:-mt-px portrait:h-0.5" />
      <span
        className={`${label} text-rose-300 landscape:top-1/2 landscape:right-[calc(50%+0.75rem)] portrait:top-[calc(50%+0.5rem)] portrait:left-3`}
      >
        Do nothing
      </span>
      <span
        className={`${label} text-emerald-300 landscape:top-1/2 landscape:left-[calc(50%+0.75rem)] portrait:bottom-[calc(50%+0.5rem)] portrait:left-3`}
      >
        {plan}
      </span>
    </div>
  );
}

function change(before: number, after: number): string {
  if (before <= 0) return "–";
  const pct = Math.round((100 * (after - before)) / before);
  return pct === 0 ? "0%" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
}

export function CompareCard({
  data,
  storm,
  brief,
  onReplay,
  onClose,
}: {
  data: Snapshot;
  storm: Storm;
  /** Only the rows about people. */
  brief: boolean;
  /** Omitted while the guided demo is driving. */
  onReplay?: () => void;
  onClose?: () => void;
}) {
  const { before } = data;
  const rows: [string, number, number, (v: number) => string][] = [
    ["Hospital cut off", before.access.cutSeconds, data.access.cutSeconds, minutes],
    ["Vehicles stranded", before.vehiclesStranded, data.vehiclesStranded, String],
    ["People affected", before.peopleAffected, data.peopleAffected, litres],
    ["Flood water", before.floodedVolume, data.floodedVolume, (v) => `${litres(v)} m³`],
    ["Damage (est.)", before.damage, data.damage, rupees],
  ];
  const same =
    data.interventions.length === 0 && data.damagePrevented === 0 &&
    Math.abs(before.floodedVolume - data.floodedVolume) < 1;
  return (
    <section
      className="panel pointer-events-auto w-full max-w-md p-3 text-xs"
      aria-label="Before and after"
    >
      <header className="flex items-center justify-between text-sm font-bold text-white">
        <span>
          Same storm, two futures{" "}
          <span className="ml-1 text-xs font-normal text-slate-400">{stormClock(data.timeSeconds, storm)}</span>
        </span>
        <span className="flex gap-1">
          {onReplay && (
            <button className="chip flex items-center gap-1 font-normal" onClick={onReplay}>
              <RotateCcw size={12} /> Replay storm
            </button>
          )}
          {onClose && (
            <button className="p-1" onClick={onClose} aria-label="Close comparison">
              <X size={14} />
            </button>
          )}
        </span>
      </header>
      <table className="mt-2 w-full tabular-nums">
        <thead>
          <tr className="text-[11px] text-slate-400">
            <th className="text-left font-normal" />
            <th className="text-right font-normal text-rose-300">Do nothing</th>
            <th className="text-right font-normal text-emerald-300">Your plan</th>
            <th className="w-14 text-right font-normal">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, brief ? 3 : undefined).map(([label, was, now, format]) => (
            <tr key={label} className="text-white">
              <td className="py-0.5 text-slate-300">{label}</td>
              <td className="text-right">{format(was)}</td>
              <td className="text-right">{format(now)}</td>
              <td className="text-right font-bold">{change(was, now)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {same && (
        <p className="mt-1 text-[11px] text-amber-300">
          Both sides match so far. Add works or clear drains, then replay the storm.
        </p>
      )}
    </section>
  );
}
