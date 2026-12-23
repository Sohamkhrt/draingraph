"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Droplets } from "lucide-react";
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BUDGET } from "@/sim/interventions";
import type { Snapshot } from "@/sim/session";
import type { ViewMode } from "../scene/shared";
import { clock, litres, rupees } from "./format";

type Tone = "good" | "warn" | "bad";
const TONE: Record<Tone, string> = {
  good: "bg-emerald-400",
  warn: "bg-amber-400",
  bad: "bg-red-500",
};

function Gauge({ label, value, fill, tone }: { label: string; value: string; fill: number; tone: Tone }) {
  return (
    <div>
      <div className="flex justify-between gap-2 text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-semibold tabular-nums text-white">{value}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${TONE[tone]}`}
          style={{ width: `${Math.min(100, Math.max(2, fill))}%` }}
        />
      </div>
    </div>
  );
}

const LEGENDS: Record<ViewMode, [string, string][]> = {
  standard: [
    ["#6bccfa", "Shallow water"],
    ["#0d4557", "Deep pooling"],
    ["#ff3830", "Road > 15 cm"],
  ],
  network: [
    ["#3ddc84", "Node < 60% load"],
    ["#ffc53d", "60–95% / part silted"],
    ["#ff4d4f", "Surcharging / choked"],
  ],
  zoning: [
    ["#2fae55", "Permeable green"],
    ["#6f86dd", "Residential runoff"],
    ["#8b4fc4", "Dense, high runoff"],
    ["#3f55b8", "Road"],
    ["#ed2626", "Active flood"],
  ],
};

export function InfoPanel({ data, view }: { data: Snapshot; view: ViewMode }) {
  // null = untouched: collapsed on phones, expanded from the md breakpoint up.
  const [open, setOpen] = useState<boolean | null>(null);
  const toggle = () => setOpen((o) => !(o ?? window.matchMedia("(min-width: 768px)").matches));
  const capacity = data.runoffCapacityPct;
  const flooded = data.floodedAreaPct;
  const overflow = data.peakOverflowLps;
  const budget = data.budgetRemaining;

  return (
    <section className="panel pointer-events-auto w-64 p-3 sm:w-72" aria-label="Info view">
      <button className="flex w-full items-center justify-between" onClick={toggle} aria-label="Toggle info panel">
        <span className="flex items-center gap-2 text-sm font-bold text-white">
          <Droplets size={16} className="text-sky-300" /> DrainGraph
        </span>
        <span className="flex items-center gap-2 text-xs tabular-nums text-slate-300">
          {clock(data.timeSeconds)}
          {open === null ? (
            <ChevronUp size={14} className="max-md:rotate-180" />
          ) : open ? (
            <ChevronUp size={14} />
          ) : (
            <ChevronDown size={14} />
          )}
        </span>
      </button>
      {open !== false && (
        <div className={`mt-3 space-y-2.5 ${open === null ? "max-md:hidden" : ""}`}>
          <Gauge
            label="Water Runoff Capacity"
            value={`${capacity.toFixed(0)}%`}
            fill={capacity}
            tone={capacity >= 90 ? "good" : capacity >= 60 ? "warn" : "bad"}
          />
          <Gauge
            label="Flooded Area (> 15 cm)"
            value={`${flooded.toFixed(2)}%`}
            fill={flooded * 25}
            tone={flooded < 0.25 ? "good" : flooded < 1 ? "warn" : "bad"}
          />
          <Gauge
            label="Peak Overflow"
            value={`${litres(overflow)} L/s`}
            fill={overflow / 150}
            tone={overflow < 500 ? "good" : overflow < 5000 ? "warn" : "bad"}
          />
          <Gauge
            label="Damage Prevented (est.)"
            value={rupees(data.damagePrevented)}
            fill={
              data.damagePrevented > 0
                ? (100 * data.damagePrevented) / (data.damagePrevented + data.damage)
                : 0
            }
            tone="good"
          />
          <Gauge
            label="Budget Remaining"
            value={rupees(budget)}
            fill={(100 * budget) / BUDGET}
            tone={budget > BUDGET * 0.4 ? "good" : budget > BUDGET * 0.15 ? "warn" : "bad"}
          />

          <div className="rounded-lg bg-black/25 p-2">
            <div className="mb-1 flex justify-between text-[10px] uppercase tracking-wide text-slate-400">
              <span className="text-sky-300">Rain mm/hr</span>
              <span className="text-rose-300">Overflow L/s</span>
            </div>
            <div className="h-16">
              {data.history.length > 1 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                  <ComposedChart data={data.history} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
                    <XAxis dataKey="minute" hide />
                    <YAxis yAxisId="rain" hide domain={[0, 120]} />
                    <YAxis yAxisId="flow" hide orientation="right" domain={[0, "dataMax + 500"]} />
                    <Tooltip
                      contentStyle={{ background: "#0f172a", border: "none", fontSize: 11 }}
                      labelFormatter={(m) => `Minute ${m}`}
                    />
                    <Area
                      yAxisId="rain"
                      dataKey="rain"
                      stroke="#7dd3fc"
                      fill="#7dd3fc33"
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="flow"
                      dataKey="overflow"
                      stroke="#fda4af"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <p className="pt-5 text-center text-xs text-slate-500">Collecting data…</p>
              )}
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-x-2 gap-y-1">
            {LEGENDS[view].map(([colour, label]) => (
              <li key={label} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                <span className="size-2.5 shrink-0 rounded-sm" style={{ background: colour }} />
                {label}
              </li>
            ))}
          </ul>
          <p className="text-[10px] leading-snug text-slate-500">
            Rational Method peak Q = {data.rationalPeakQ.toFixed(1)} m³/s. Damage and costs are
            planning-grade estimates.
          </p>
        </div>
      )}
    </section>
  );
}
