"use client";

import { ArrowRight, Droplets, PlayCircle } from "lucide-react";
import type { DemoView } from "../useGuidedDemo";

export function WelcomeCard({ onDemo, onExplore }: { onDemo: () => void; onExplore: () => void }) {
  return (
    <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-slate-950/45 p-4">
      <section className="panel w-full max-w-md p-6 text-center" aria-label="Welcome">
        <Droplets size={34} className="mx-auto text-sky-300" />
        <h1 className="mt-2 text-2xl font-bold text-white">DrainGraph</h1>
        <p className="mt-2 text-sm text-slate-300">
          Hindmata, Mumbai. The cloudburst of 26 July 2005 is about to hit, and an ambulance has to
          reach KEM Hospital. You have ₹130 crore to keep the road open.
        </p>
        <button
          className="chip chip-on mt-5 flex w-full items-center justify-center gap-2 py-2.5 text-sm font-semibold"
          onClick={onDemo}
        >
          <PlayCircle size={18} /> Take the guided demo
        </button>
        <button className="chip mt-2 w-full py-2 text-sm" onClick={onExplore}>
          Explore on my own
        </button>
      </section>
    </div>
  );
}

export function DemoCard({ demo }: { demo: DemoView }) {
  return (
    <section
      className="panel pointer-events-auto w-full max-w-xl p-4"
      aria-label="Guided demo"
      aria-live="polite"
    >
      <div className="flex items-center gap-1.5">
        {Array.from({ length: demo.count }, (_, i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full ${i <= demo.index ? "bg-sky-400" : "bg-white/15"}`}
          />
        ))}
      </div>
      <h2 className="mt-3 text-base font-bold text-white">{demo.title}</h2>
      <p className="mt-1 text-sm leading-snug text-slate-200">{demo.body}</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <button className="text-xs text-slate-400 hover:text-white" onClick={demo.onExit}>
          Exit demo
        </button>
        <button
          className="chip chip-on flex items-center gap-1.5 px-4 py-2 text-sm font-semibold"
          disabled={!demo.ready}
          onClick={demo.onNext}
        >
          {demo.ready ? demo.nextLabel : demo.waitLabel}
          {demo.ready && <ArrowRight size={15} />}
        </button>
      </div>
    </section>
  );
}
