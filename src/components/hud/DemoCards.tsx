"use client";

import { ArrowRight } from "lucide-react";
import type { DemoView } from "../useGuidedDemo";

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
