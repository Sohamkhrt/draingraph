"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { spent } from "@/sim/interventions";
import type { Snapshot } from "@/sim/session";
import type { IntroView } from "../useIntro";

export function IntroOverlay({
  intro,
  data,
  onPlay,
  onReplay,
  onDemo,
  onSources,
}: {
  intro: IntroView;
  data: Snapshot;
  onPlay: () => void;
  onReplay: () => void;
  onDemo: () => void;
  onSources: () => void;
}) {
  const { beat } = intro;
  const done = beat === "result";
  const stuck = Math.round(data.before.access.cutSeconds / 60);
  const now = Math.round(data.access.cutSeconds / 60);
  const crore = Math.round(spent(data.interventions) / 1e7);
  const line = {
    storm: "Mumbai’s 2005 cloudburst hits Hindmata.",
    ambulance: "An ambulance must reach the hospital.",
    stuck: "The road floods. No way through.",
    fix: "Raise the road. Same storm.",
    result: now === 0 ? "The ambulance gets through." : "The hospital is cut off for less time.",
  }[beat];

  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-between bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/20">
      <header className="flex items-center justify-between p-4 text-sm font-bold text-white">
        DrainGraph
        {!done && (
          <button className="chip pointer-events-auto px-3 py-1.5" onClick={onPlay}>
            Skip
          </button>
        )}
      </header>
      <section className="px-4 pb-4 text-center" aria-label="Opening story">
        <h1
          key={beat}
          aria-live="polite"
          className="story-line text-3xl font-extrabold tracking-tight text-balance text-white drop-shadow-lg sm:text-5xl"
        >
          {line}
        </h1>
        {done && (
          <div className="story-line">
            <p className="mt-3 text-lg text-slate-100 sm:text-2xl">
              Hospital cut off: <s className="text-red-400">{stuck} min</s>{" "}
              <b className="text-emerald-300">{now} min</b>
              <span className="text-slate-300"> for about ₹{crore} crore</span>
            </p>
            <div className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                className="chip chip-on flex items-center gap-2 px-6 py-3 text-base font-bold"
                onClick={onPlay}
                autoFocus
              >
                Try it yourself <ArrowRight size={18} />
              </button>
              <button className="chip flex items-center gap-1.5 px-4 py-3 text-sm" onClick={onReplay}>
                <RotateCcw size={14} /> Watch again
              </button>
              <button className="chip px-4 py-3 text-sm" onClick={onDemo}>
                See how it works
              </button>
            </div>
          </div>
        )}
        <button
          className="pointer-events-auto mt-5 text-[11px] text-slate-300 underline-offset-2 hover:underline"
          onClick={onSources}
        >
          Real streets, simulated flood. Figures are estimates. © OpenStreetMap contributors
        </button>
      </section>
    </div>
  );
}
