"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { BlockDiagram } from "@/components/BlockDiagram";
import { CrossSection } from "@/components/CrossSection";
import { Sources } from "@/components/Sources";
import { HOLDS_UP_TO, PHASES, RESULTS, SPONGE_MM, STORM_SECONDS, STORMS } from "@/sim/concept";
import { Session, type Layer } from "@/sim/session";

const CityScene = dynamic(() => import("@/components/CityScene"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-xl text-slate-200">Building Hindmata…</p>,
});

const HUD_INTERVAL_MS = 150;

const LAYERS: Record<Layer, string> = { old: "Old drains", today: "With tanks (today)", new: "Sponge blocks" };

interface Step {
  title: string;
  layer: Layer;
  /** Rain to run on arrival, mm/hr. */
  rain?: number;
  section?: boolean;
  xray?: boolean;
}

const STEPS: Step[] = [
  { title: "Hindmata floods", layer: "old", rain: 65 },
  { title: "How the drains work now", layer: "old", section: true, xray: true },
  { title: "Why they fail", layer: "old", rain: 95, section: true },
  { title: "A new idea: sponge blocks", layer: "new" },
  { title: "Old and new, same storm", layer: "new", rain: 95, section: true },
  { title: "Cost and time", layer: "new" },
  { title: "What it cannot do", layer: "new" },
];

const hectares = (n: number) => (n === 0 ? "none" : `${n.toFixed(n < 1 ? 2 : 1)} ha`);

export default function Home() {
  const [session] = useState(() => new Session());
  const [at, setAt] = useState(0);
  const [layer, setLayer] = useState<Layer>("old");
  const [peak, setPeak] = useState<(typeof STORMS)[number]["peak"]>(95);
  const [section, setSection] = useState(false);
  const [run, setRun] = useState(0);
  const [home, setHome] = useState(0);
  const [sources, setSources] = useState(false);
  const [, setTick] = useState(0);
  const step = STEPS[at];

  const redraw = useCallback(() => setTick((n) => n + 1), []);

  // The first storm runs as soon as the page opens.
  useEffect(() => {
    session.reset(65);
    session.start();
  }, [session]);

  // Fixed-step physics every frame; React only hears about it a few times a second.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let drawn = last;
    const loop = (now: number) => {
      const wasRunning = session.playing;
      session.advance((now - last) / 1000);
      last = now;
      if (wasRunning && (!session.playing || now - drawn >= HUD_INTERVAL_MS)) {
        drawn = now;
        redraw();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [session, redraw]);

  const show = (which: Layer) => {
    session.show(which);
    setLayer(which);
  };

  const play = (rain: number | undefined) => {
    session.reset(rain ?? session.peak);
    if (rain) session.start();
    setRun((n) => n + 1);
  };

  const go = (to: number) => {
    const next = STEPS[to];
    setAt(to);
    show(next.layer);
    setSection(!!next.section);
    if (next.rain) setPeak(next.rain === 65 ? 65 : 95);
    play(next.rain);
    setHome((n) => n + 1);
  };

  const comparing = at === 4;
  const result = RESULTS[peak];
  const minute = Math.round(session.state.time / 60);

  return (
    <main className="flex h-dvh w-full flex-col lg:flex-row">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-slate-900">
        <div className="relative min-h-0 flex-1">
          <CityScene session={session} layer={layer} run={run} xray={!!step.xray} orbit={at === 0 || at === 3} home={home} />
          <div className="absolute top-2 right-2 flex gap-2">
            <button className="btn text-base" aria-pressed={section} onClick={() => setSection(!section)}>
              Cross-section
            </button>
            <button className="btn text-base" onClick={() => setHome((n) => n + 1)}>
              Reset view
            </button>
          </div>
          <p className="absolute bottom-2 left-2 rounded border-2 border-slate-800 bg-[#fbfaf4] px-2">
            {LAYERS[layer]}
            {session.state.time > 0 && ` · minute ${minute} of ${STORM_SECONDS / 60}`}
          </p>
        </div>
        {section && (
          <div className="shrink-0 border-t-2 border-slate-800 bg-[#fbfaf4] px-1">
            <CrossSection session={session} layer={layer} />
          </div>
        )}
      </div>

      <aside className="panel flex h-[54dvh] shrink-0 flex-col lg:h-auto lg:w-[25rem]">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 text-lg leading-snug sm:p-4" key={at}>
          <h1 className="text-3xl leading-none">{step.title}</h1>

          {at === 0 && (
            <>
              <p>
                A junction in Mumbai’s Parel. Every monsoon it goes under water, up to about four feet, and buses, shops
                and the way to KEM Hospital suffer with it.
              </p>
              <p>This is one hour of heavy rain on its old drains, run in our simulation.</p>
            </>
          )}

          {at === 1 && (
            <>
              <ol className="list-decimal pl-6">
                <li>Rain runs off roofs and roads into street gutters.</li>
                <li>It drops into one pipe under Dr Ambedkar Road and flows downhill by gravity.</li>
                <li>Outlets and pumping stations pass it on towards the sea.</li>
              </ol>
              <p>The pipes were built for about 25 mm of rain an hour.</p>
              <p>Since 2021 the city has added two underground tanks that hold some of the overflow.</p>
            </>
          )}

          {at === 2 && (
            <>
              <ul className="list-disc pl-6">
                <li>It can rain several times faster than the pipes carry.</li>
                <li>Hindmata is a bowl, so water from around it collects there.</li>
                <li>Roofs and concrete soak up almost nothing, so it all arrives at once.</li>
              </ul>
              <p className="text-[#c8362f]">
                Pipes full right now: {session.fullPipes("old").length} of {session.city.edges.length}
              </p>
              <p>A full pipe cannot take more, so the water stays in the street.</p>
            </>
          )}

          {at === 3 && (
            <>
              <p>
                Stop rain where it falls. Every 100 m block holds its first {SPONGE_MM} mm, so the old pipes get far
                less of a rush.
              </p>
              <BlockDiagram />
              <ul className="list-disc pl-6">
                <li>
                  <b className="font-normal underline">Before rain:</b> the stores are empty and the drains clean.
                </li>
                <li>
                  <b className="font-normal underline">During:</b> water soaks into paving and soak beds and waits
                  underground. The two tanks take any extra.
                </li>
                <li>
                  <b className="font-normal underline">After:</b> it trickles out into the pipes and ground, ready for
                  the next storm.
                </li>
              </ul>
              <p className="text-base opacity-70">
                We simulate the holding. The slow release between storms, and the sensors, are not simulated.
              </p>
            </>
          )}

          {comparing && (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Storm">
                {STORMS.map((storm) => (
                  <button
                    key={storm.peak}
                    className="btn text-base"
                    aria-pressed={peak === storm.peak}
                    onClick={() => {
                      setPeak(storm.peak);
                      play(storm.peak);
                    }}
                  >
                    {storm.name}
                  </button>
                ))}
              </div>
              <p className="text-base">
                A one hour storm peaking at {peak} mm an hour. Tap a row to see it. Street area more than ankle deep:
              </p>
              <div className="flex flex-col gap-2" role="group" aria-label="Drainage system">
                {(Object.keys(LAYERS) as Layer[]).map((which) => (
                  <button key={which} className="btn flex justify-between" aria-pressed={layer === which} onClick={() => show(which)}>
                    <span>{LAYERS[which]}</span>
                    <span>{hectares(result[which])}</span>
                  </button>
                ))}
              </div>
              <p>
                {peak === 190
                  ? "Still flooded. A storm like 2005 is too big for this, though less water stands in the street."
                  : peak === 95
                    ? "Nearly dry: two small spots still pass ankle deep."
                    : "No street goes ankle deep."}
              </p>
              <button className="btn text-base" onClick={() => play(peak)}>
                Replay the storm
              </button>
            </>
          )}

          {at === 5 && (
            <>
              {PHASES.map((phase, i) => (
                <section key={phase.name} className="card text-left">
                  <h2 className="text-xl">
                    {phase.when}: {phase.name}
                  </h2>
                  <p className="text-base">{phase.what}</p>
                  <p className="text-base">
                    {phase.cost} so far. Flooded in heavy rain: {hectares(RESULTS[65].phases[i])}; severe:{" "}
                    {hectares(RESULTS[95].phases[i])}.
                  </p>
                </section>
              ))}
              <p className="text-base">
                Today, for comparison: {hectares(RESULTS[65].today)} and {hectares(RESULTS[95].today)}.
              </p>
              <p className="text-base opacity-70">
                Costs and years are our rough estimates, from a commercial Indian paving price guide. Drain cleaning, sensors,
                upkeep and land are not included. For scale, BMC’s Hindmata tanks cost a reported ₹130 crore.
              </p>
            </>
          )}

          {at === 6 && (
            <>
              <ul className="list-disc pl-6">
                <li>
                  It cannot stop every flood. In our model streets stay below ankle deep up to a peak of about{" "}
                  {HOLDS_UP_TO} mm an hour. Above that they begin to flood.
                </li>
                <li>It assumes the stores start empty. Days of nonstop rain would fill them.</li>
                <li>Mumbai’s high water table and tides could slow the draining. Each site needs a soil test.</li>
                <li>Porous surfaces clog. Without cleaning they stop working.</li>
                <li>Our model is not calibrated, and it misses reported flooding at Dadar TT and KEM Hospital.</li>
              </ul>
              <p>Next: survey the real pipes, test soil, and build the pilot with water sensors.</p>
              <button className="btn text-base" onClick={() => setSources(true)}>
                Sources and estimates
              </button>
            </>
          )}
        </div>

        <nav className="flex items-center justify-between gap-2 border-t-2 border-dashed border-slate-400 p-3">
          <button className="btn" disabled={at === 0} onClick={() => go(at - 1)}>
            Back
          </button>
          <span className="text-center text-base leading-tight">
            {at + 1} of {STEPS.length}
            <button className="link block text-xs" onClick={() => setSources(true)}>
              © OpenStreetMap contributors
            </button>
          </span>
          <button className="btn primary" onClick={() => go(at === STEPS.length - 1 ? 0 : at + 1)}>
            {at === STEPS.length - 1 ? "Start again" : "Next"}
          </button>
        </nav>
      </aside>

      {sources && <Sources onClose={() => setSources(false)} />}
    </main>
  );
}
