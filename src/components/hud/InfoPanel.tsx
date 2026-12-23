"use client";

import { useState, useSyncExternalStore } from "react";
import { Ambulance, ChevronDown, ChevronUp, Droplets, Info } from "lucide-react";
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BUDGET } from "@/sim/interventions";
import type { Access, Snapshot, Storm } from "@/sim/session";
import type { ViewMode } from "../scene/shared";
import { litres, minutes, rupees, stormClock } from "./format";

type Tone = "good" | "warn" | "bad";
const BAR: Record<Tone, string> = { good: "bg-emerald-400", warn: "bg-amber-400", bad: "bg-red-500" };
const TEXT: Record<Tone, string> = { good: "text-emerald-300", warn: "text-amber-300", bad: "text-red-400" };

function Gauge({ label, value, fill, tone }: { label: string; value: string; fill: number; tone: Tone }) {
  return (
    <div>
      <div className="flex justify-between gap-2 text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-semibold tabular-nums text-white">{value}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${BAR[tone]}`}
          style={{ width: `${Math.min(100, Math.max(2, fill))}%` }}
        />
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: Tone }) {
  return (
    <div className="rounded-lg bg-white/5 px-2 py-1.5">
      <div className={`text-lg font-bold leading-tight tabular-nums ${TEXT[tone]}`}>{value}</div>
      <div className="text-[11px] leading-tight text-slate-400">{label}</div>
    </div>
  );
}

export function accessTone({ route, dryMinutes }: Access): Tone {
  if (!route) return "bad";
  return route.minutes > dryMinutes + 0.3 ? "warn" : "good";
}

function AccessCard({ access }: { access: Access }) {
  const tone = accessTone(access);
  const { route, cutSeconds } = access;
  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 ring-1 ${
        tone === "bad"
          ? "bg-red-600/25 ring-red-500"
          : tone === "warn"
            ? "bg-amber-500/15 ring-amber-400/60"
            : "bg-emerald-500/15 ring-emerald-400/50"
      }`}
    >
      <Ambulance size={24} className={`shrink-0 ${TEXT[tone]}`} />
      <div className="min-w-0">
        <div className={`text-sm font-bold leading-tight ${TEXT[tone]}`}>
          {!route ? "Hospital cut off" : tone === "warn" ? "Forced to detour" : "Route open"}
        </div>
        <div className="text-[11px] leading-tight text-slate-300">
          {route
            ? `Hindmata to KEM in ${route.minutes.toFixed(1)} min`
            : `No dry street to KEM for ${minutes(cutSeconds)}`}
        </div>
      </div>
    </div>
  );
}

const LEGENDS: Record<ViewMode, [string, string][]> = {
  standard: [
    ["#38f0a0", "Ambulance route"],
    ["#ff3b30", "Route cut off"],
    ["#4c6a70", "Flood water"],
    ["#ffa52e", "Stranded vehicle"],
  ],
  network: [
    ["#3ddc84", "Node < 60% load"],
    ["#ffc53d", "60–95% / part silted"],
    ["#ff4d4f", "Surcharging / choked"],
  ],
  zoning: [
    ["#2fae55", "Park"],
    ["#6f86dd", "Homes"],
    ["#8b4fc4", "Shops, high runoff"],
    ["#3f55b8", "Road"],
    ["#8a8f9b", "Railway"],
    ["#ed2626", "Deep flood"],
  ],
};

const WIDE = "(min-width: 768px)";
const isWide = () => window.matchMedia(WIDE).matches;
function onWidthChange(notify: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

export function InfoPanel({
  data,
  view,
  storm,
  onSources,
}: {
  data: Snapshot;
  view: ViewMode;
  storm: Storm;
  onSources: () => void;
}) {
  // null = untouched: collapsed on phones, expanded from the md breakpoint up.
  const [choice, setChoice] = useState<boolean | null>(null);
  const wide = useSyncExternalStore(onWidthChange, isWide, () => true);
  const open = choice ?? wide;
  const capacity = data.runoffCapacityPct;
  const budget = data.budgetRemaining;

  return (
    <section className="panel pointer-events-auto w-64 p-3 sm:w-72" aria-label="Info view">
      <button className="flex w-full items-center justify-between" onClick={() => setChoice(!open)} aria-label="Toggle info panel">
        <span className="flex items-center gap-2 text-left text-sm font-bold leading-tight text-white">
          <Droplets size={16} className="text-sky-300" />
          <span>
            DrainGraph
            <span className="block text-[11px] font-normal text-slate-400">Hindmata, Mumbai</span>
          </span>
        </span>
        <span className="flex items-center gap-2 text-xs tabular-nums text-slate-300">
          {stormClock(data.timeSeconds, storm)}
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-2.5">
          <AccessCard access={data.access} />
          <div className="grid grid-cols-2 gap-1.5">
            <Stat
              label="people in flooded blocks"
              value={litres(data.peopleAffected)}
              tone={data.peopleAffected < 1000 ? "good" : data.peopleAffected < 5000 ? "warn" : "bad"}
            />
            <Stat
              label="vehicles stranded"
              value={String(data.vehiclesStranded)}
              tone={data.vehiclesStranded === 0 ? "good" : data.vehiclesStranded < 10 ? "warn" : "bad"}
            />
            <Stat
              label="of the area under 15 cm+"
              value={`${data.floodedAreaPct.toFixed(1)}%`}
              tone={data.floodedAreaPct < 0.5 ? "good" : data.floodedAreaPct < 3 ? "warn" : "bad"}
            />
            <Stat
              label="damage so far (est.)"
              value={rupees(data.damage)}
              tone={data.damage < 1_00_00_000 ? "good" : data.damage < 10_00_00_000 ? "warn" : "bad"}
            />
          </div>
          <Gauge
            label="Rain the drains can carry"
            value={`${capacity.toFixed(0)}%`}
            fill={capacity}
            tone={capacity >= 90 ? "good" : capacity >= 60 ? "warn" : "bad"}
          />
          <Gauge
            label="Budget remaining"
            value={rupees(budget)}
            fill={(100 * budget) / BUDGET}
            tone={budget > BUDGET * 0.4 ? "good" : budget > BUDGET * 0.15 ? "warn" : "bad"}
          />

          <div className="rounded-lg bg-black/25 p-2">
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span className="text-sky-300">Rain, mm/hr</span>
              <span className="text-rose-300">People affected</span>
            </div>
            <div className="h-14">
              {data.history.length > 1 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                  <ComposedChart data={data.history} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
                    <XAxis dataKey="minute" hide />
                    <YAxis yAxisId="rain" hide domain={[0, 200]} />
                    <YAxis yAxisId="people" hide orientation="right" domain={[0, "dataMax + 500"]} />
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
                      yAxisId="people"
                      dataKey="people"
                      stroke="#fda4af"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <p className="pt-4 text-center text-xs text-slate-500">Collecting data…</p>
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
        </div>
      )}
      <button
        className="mt-2 flex items-start gap-1 text-left text-[11px] leading-snug text-slate-400 hover:text-white"
        onClick={onSources}
      >
        <Info size={12} className="mt-0.5 shrink-0" />
        {open
          ? "Map © OpenStreetMap contributors, Overture. What is real and what is estimated"
          : "© OpenStreetMap. Sources and estimates"}
      </button>
    </section>
  );
}
