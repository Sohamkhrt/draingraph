"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { createSound, type Sound } from "@/components/sound";
import { Sources } from "@/components/Sources";
import { score, STORM_SECONDS, type ScenarioId } from "@/sim/game";
import { BUDGET, COIN, INTERVENTION_INFO } from "@/sim/interventions";
import type { Advice } from "@/sim/notes";
import { requestAdvice } from "@/sim/notesClient";
import { Session } from "@/sim/session";
import type { InterventionKind } from "@/sim/types";

const CityScene = dynamic(() => import("@/components/CityScene"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-xl text-slate-200">Building Hindmata…</p>,
});

type Phase = "start" | "build" | "storm" | "result";

/** About 10 React updates a second; the map reads the simulation directly. */
const HUD_INTERVAL_MS = 100;
const TOOLS: InterventionKind[] = ["bioswale", "culvert", "tank"];

function Coins({ left }: { left: number }) {
  return (
    <p className="flex items-center gap-2 text-lg" aria-label={`${left} coins left`}>
      <span className="flex gap-1" aria-hidden>
        {Array.from({ length: BUDGET / COIN }, (_, i) => (
          <i key={i} className={i < left ? "coin" : "coin spent"} />
        ))}
      </span>
      {left} left
    </p>
  );
}

export default function Home() {
  const [session] = useState(() => new Session());
  const [data, setData] = useState(() => session.snapshot());
  const [phase, setPhase] = useState<Phase>("start");
  const [tool, setTool] = useState<InterventionKind>("bioswale");
  const [notice, setNotice] = useState<string | null>(null);
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [without, setWithout] = useState(false);
  const [sources, setSources] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const sound = useRef<Sound | null>(null);
  const [home, setHome] = useState(0);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  const refresh = useCallback(() => setData(session.snapshot()), [session]);

  // Fixed-step physics every frame; React only hears about it ten times a second.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let lastHud = last;
    const loop = (now: number) => {
      const wasRunning = session.playing;
      session.advance((now - last) / 1000);
      last = now;
      if (session.takeAlerts().length) sound.current?.alert();
      sound.current?.rain(Math.min(1, session.rainNow / 95));
      const ended = wasRunning && session.done;
      if (ended) session.stop();
      if (ended || (session.playing && now - lastHud >= HUD_INTERVAL_MS)) {
        lastHud = now;
        refresh();
      }
      if (ended) setPhase("result");
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [session, refresh]);

  // The tip replays the storm in a worker once the result is up.
  const graded = phase === "result";
  useEffect(() => {
    if (!graded) return;
    return requestAdvice(
      { scenarioId: session.scenarioId, works: session.interventions, budget: session.budgetRemaining },
      setAdvice,
    );
  }, [graded, session]);

  useEffect(() => () => sound.current?.close(), []);

  const toggleSound = () => {
    if (soundOn) {
      sound.current?.close();
      sound.current = null;
    } else sound.current = createSound();
    setSoundOn(!soundOn);
  };

  const build = (scenarioId: ScenarioId = session.scenarioId) => {
    if (scenarioId !== session.scenarioId) session.setWorks([]);
    session.reset(scenarioId);
    setPhase("build");
    setNotice(null);
    setAdvice(null);
    setWithout(false);
    setHome((n) => n + 1);
    refresh();
  };

  const rain = () => {
    session.reset();
    session.start(1);
    setPhase("storm");
    setNotice(null);
    refresh();
  };

  const place = (target: string) => {
    setNotice(session.toggleWork(tool, target));
    refresh();
  };

  const clear = (nodeId: string) => {
    session.dispatch(nodeId);
    refresh();
  };

  const coins = Math.round(data.budgetRemaining / COIN);
  const clogged = Object.keys(data.blockages).filter((id) => data.blockages[id] > 0);
  const { stars, cutPct } = score(data, session.scenarioId);
  const first = session.scenarioId === "ward-a";

  return (
    <main className="flex h-dvh w-full flex-col lg:flex-row">
      <div className="relative min-h-0 min-w-0 flex-1 bg-slate-900">
        <CityScene
          session={session}
          layer={phase === "result" && without ? "before" : "live"}
          tool={phase === "build" && ready ? tool : null}
          works={data.interventions}
          orbit={phase === "start"}
          alerts={phase === "storm"}
          home={home}
          onReady={onReady}
          onSite={place}
          onClear={clear}
        />
        {phase !== "start" && (
          <button className="btn absolute top-2 right-2 text-base" onClick={() => setHome((n) => n + 1)}>
            Reset view
          </button>
        )}
      </div>

      <aside className="panel flex max-h-[55dvh] shrink-0 flex-col gap-3 overflow-y-auto p-3 sm:p-4 lg:max-h-none lg:w-80">
        <header className="flex items-start justify-between gap-2">
          <h1 className="text-3xl leading-none">Beat the Monsoon</h1>
          <button className="link" onClick={toggleSound} aria-pressed={soundOn}>
            {soundOn ? "Sound on" : "Sound off"}
          </button>
        </header>

        {phase === "start" && (
          <>
            <p className="text-xl leading-snug">
              Hindmata, in Mumbai, floods every monsoon. You have 10 coins. Keep the streets dry.
            </p>
            <button className="btn primary" onClick={() => build()}>
              Play
            </button>
          </>
        )}

        {phase === "build" && (
          <>
            <Coins left={coins} />
            <div className="grid grid-cols-3 gap-2 lg:grid-cols-1" role="group" aria-label="Tools">
              {TOOLS.map((kind) => {
                const info = INTERVENTION_INFO[kind];
                return (
                  <button key={kind} className={`btn tool ${kind}`} aria-pressed={tool === kind} onClick={() => setTool(kind)}>
                    <b>{info.label}</b>
                    <span>{info.does}</span>
                    <span>{info.coins === 1 ? "1 coin" : `${info.coins} coins`}</span>
                  </button>
                );
              })}
            </div>
            <p className="min-h-6" aria-live="polite">
              {notice ?? "Tap a glowing circle to build there. Drag to look around."}
            </p>
            <button className="btn primary" onClick={rain}>
              Start the rain
            </button>
          </>
        )}

        {phase === "storm" && (
          <>
            <p className="text-xl">{session.scenario.name}</p>
            <progress max={STORM_SECONDS} value={data.timeSeconds} aria-label="Storm so far" />
            <p className="min-h-14 text-xl leading-snug" aria-live="assertive">
              {clogged.length ? "A drain is clogged! Tap it on the map to clear it." : "Watch where the water goes."}
            </p>
            <div className="border-t-2 border-dashed border-slate-400 pt-2 leading-snug">
              <p className="text-xl text-[#c8362f]">
                Pipes full: {data.fullPipes.length} of {session.city.edges.length}
              </p>
              <p>
                The drains carry about 25 mm of rain an hour. This storm brings up to {session.scenario.peak}.
              </p>
            </div>
          </>
        )}

        {phase === "result" && (
          <>
            <p className="text-5xl tracking-widest text-amber-600" role="img" aria-label={`${stars} of 3 stars`}>
              {"★".repeat(stars)}
              {"☆".repeat(3 - stars)}
            </p>
            <p className="text-2xl leading-tight">
              {cutPct > 0 ? `Your plan cut the flood by ${cutPct}%.` : "The flood was as bad as with nothing built."}
            </p>
            {!first && (
              <p className="leading-snug">
                In a storm this big the drains further down fill up too, so bigger pipes help far less than soaking
                water up or storing it.
              </p>
            )}
            {advice && (
              <p className="leading-snug">
                Tip: a {INTERVENTION_INFO[advice.work.kind].label.toLowerCase()} {advice.place} would cut {advice.extraPct}% more.
              </p>
            )}
            <button className="btn" aria-pressed={without} onClick={() => setWithout(!without)}>
              {without ? "Show my plan" : "Show it with nothing built"}
            </button>
            <button className="btn" onClick={() => build()}>
              Try again
            </button>
            <button className="btn primary" onClick={() => build(first ? "ward-b" : "ward-a")}>
              {first ? "Next: a bigger storm" : "Back to the first storm"}
            </button>
          </>
        )}

        <button className="link mt-auto self-start text-sm" onClick={() => setSources(true)}>
          © OpenStreetMap contributors. Sources and estimates
        </button>
      </aside>

      {sources && <Sources onClose={() => setSources(false)} />}
    </main>
  );
}
