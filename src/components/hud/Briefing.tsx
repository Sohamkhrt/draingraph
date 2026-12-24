"use client";

import { Play } from "lucide-react";
import type { Scenario } from "@/sim/game";
import type { Snapshot } from "@/sim/session";
import { count, money } from "./format";

export type Preview = "off" | "running" | "done";

export function Briefing({
  scenario,
  preview,
  data,
  onStart,
  onPreview,
  onBack,
}: {
  scenario: Scenario;
  preview: Preview;
  data: Snapshot;
  onStart: () => void;
  onPreview: () => void;
  onBack: () => void;
}) {
  if (preview === "running") {
    return (
      <div className="glass pointer-events-auto flex items-center gap-3 px-4 py-2 text-sm text-slate-200">
        <span>
          <b className="text-rose-400">₹0 spent.</b> Watch the street…{" "}
          <span className="tabular-nums">{Math.min(60, Math.floor(data.timeSeconds / 60))}s / 60s</span>
        </span>
        <button className="chip" onClick={onBack}>
          Skip
        </button>
      </div>
    );
  }
  return (
    <section className="card-in glass pointer-events-auto w-full max-w-sm p-6 text-center" aria-label="Briefing">
      <h1 className="text-4xl font-extrabold tracking-tight text-white">DrainGraph</h1>
      <p className="text-sm font-semibold tracking-widest text-cyan-400 uppercase">Beat the Monsoon</p>
      {preview === "done" ? (
        <p className="mt-4 text-sm text-slate-200">
          With ₹0 spent, <b className="text-rose-400 tabular-nums">{count(data.baselineVolume)} m³</b> of flood water
          collects and damage reaches <b className="text-rose-400 tabular-nums">{money(data.baselineDamage)}</b>. Can you
          do better?
        </p>
      ) : (
        <p className="mt-4 text-sm text-slate-200">
          You have ₹5 Cr to protect the arterial corridor before a {scenario.peak} mm/hr cloudburst hits.
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button className="btn-primary" onClick={onStart} autoFocus>
          <Play size={16} fill="currentColor" /> Start Scenario
        </button>
        {preview === "off" && (
          <button className="chip px-4 py-2.5 text-sm" onClick={onPreview}>
            Compare Baseline
          </button>
        )}
      </div>
      <p className="mt-4 text-[11px] text-slate-400">Real Hindmata, Mumbai. Simulated flood.</p>
    </section>
  );
}
