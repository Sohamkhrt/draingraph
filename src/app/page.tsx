"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Briefing, type Preview } from "@/components/hud/Briefing";
import { Dock } from "@/components/hud/Dock";
import { money } from "@/components/hud/format";
import { Scorecard } from "@/components/hud/Scorecard";
import { SourcesCard } from "@/components/hud/SourcesCard";
import { SiltToasts, StormHud } from "@/components/hud/StormHud";
import { TopBar, type Phase } from "@/components/hud/TopBar";
import { ViewSwitcher } from "@/components/hud/ViewSwitcher";
import type { ViewMode } from "@/components/scene/shared";
import { createSound, type Sound } from "@/components/sound";
import type { ScenarioId } from "@/sim/game";
import { INTERVENTION_INFO } from "@/sim/interventions";
import type { Advice } from "@/sim/notes";
import { requestAdvice } from "@/sim/notesClient";
import { Session } from "@/sim/session";
import type { Intervention, InterventionKind } from "@/sim/types";

const CityScene = dynamic(() => import("@/components/CityScene"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-slate-300">Building the ward…</p>,
});

/** About 10 HUD updates a second; the 3D scene reads the simulation directly. */
const HUD_INTERVAL_MS = 100;
const PREVIEW_SPEED = 8;

function siteName(session: Session, kind: InterventionKind, target: string): string {
  const node = (id: string) => session.city.nodes.find((n) => n.id === id)!.name;
  const info = INTERVENTION_INFO[kind];
  if (info.target === "node") return node(target);
  if (info.target === "edge") {
    const edge = session.city.edges.find((e) => e.id === target)!;
    return `${node(edge.from)} → ${node(edge.to)}`;
  }
  return "100 m site";
}

export default function Home() {
  const [session] = useState(() => new Session());
  const [data, setData] = useState(() => session.snapshot());
  const [phase, setPhase] = useState<Phase>("briefing");
  const [preview, setPreview] = useState<Preview>("off");
  const [tool, setTool] = useState<InterventionKind>("bioswale");
  const [view, setView] = useState<ViewMode>("standard");
  const [speed, setSpeed] = useState(1);
  const [hover, setHover] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<Intervention[][]>([]);
  const [advice, setAdvice] = useState<Advice | null | undefined>(undefined);
  const [inspecting, setInspecting] = useState(false);
  const [home, setHome] = useState(0);
  const [ready, setReady] = useState(false);
  const [sources, setSources] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const sound = useRef<Sound | null>(null);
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
      if (ended) {
        setPreview((p) => (p === "running" ? "done" : p));
        setPhase((p) => (p === "storm" ? "results" : p));
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [session, refresh]);

  // The Engineer's Note replays the storm in a worker once the scorecard is up.
  const graded = phase === "results";
  useEffect(() => {
    if (!graded) return;
    return requestAdvice(
      { scenarioId: session.scenarioId, works: session.interventions, budget: session.budgetRemaining },
      setAdvice,
    );
  }, [graded, session]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => () => sound.current?.close(), []);

  const toggleSound = () => {
    if (soundOn) {
      sound.current?.close();
      sound.current = null;
    } else sound.current = createSound();
    setSoundOn(!soundOn);
  };

  /** Dry street, same works. */
  const toBuild = (scenarioId: ScenarioId = session.scenarioId) => {
    session.reset(scenarioId);
    setPhase("build");
    setPreview("off");
    setAdvice(undefined);
    setInspecting(false);
    setHome((n) => n + 1);
    refresh();
  };

  const changeScenario = (id: ScenarioId) => {
    if (id === session.scenarioId) return;
    if (phase === "briefing") {
      session.reset(id);
      setPreview("off");
      refresh();
      return;
    }
    session.setWorks([]);
    setHistory([]);
    toBuild(id);
  };

  const commit = (change: () => string | null) => {
    const before = session.interventions;
    const problem = change();
    if (!problem && session.interventions !== before) setHistory((h) => [...h, before]);
    setNotice(problem);
    refresh();
  };

  const place = (target: string) => commit(() => session.toggleWork(tool, target));

  const dispatch = (nodeId: string) => {
    if (phase !== "storm") return;
    setNotice(session.dispatch(nodeId));
    refresh();
  };

  const run = () => {
    session.reset();
    session.start(speed);
    setPhase("storm");
    setNotice(null);
    setHover(null);
    refresh();
  };

  const startPreview = () => {
    session.reset();
    session.start(PREVIEW_SPEED);
    setPreview("running");
    refresh();
  };

  const stopPreview = () => {
    session.reset();
    setPreview("off");
    refresh();
  };

  const comparing = phase === "results" && inspecting;
  const info = INTERVENTION_INFO[tool];
  const hint =
    notice ??
    (hover
      ? `${info.label} · ${siteName(session, tool, hover)} · ${
          session.interventions.some((w) => w.kind === tool && w.target === hover) ? "click to remove" : money(info.cost)
        }`
      : "Click a glowing site to build. Click it again to remove.");

  return (
    <main className="relative h-dvh w-full overflow-hidden tabular-nums">
      <CityScene
        session={session}
        view={view}
        building={phase === "build" && ready ? tool : null}
        interventions={data.interventions}
        comparing={comparing}
        orbit={phase === "briefing" && preview === "off"}
        alerts={phase === "storm"}
        home={home}
        onReady={onReady}
        onSite={place}
        onHoverSite={setHover}
        onDispatch={dispatch}
      />

      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center gap-2 p-2 select-none sm:p-3">
        {phase !== "briefing" && (
          <TopBar
            phase={phase}
            scenarioId={session.scenarioId}
            budget={data.budgetRemaining}
            sound={soundOn}
            onScenario={changeScenario}
            onSound={toggleSound}
          />
        )}
        {phase === "storm" && (
          <>
            <StormHud
              data={data}
              speed={speed}
              title={session.scenario.short}
              onSpeed={(s) => {
                setSpeed(s);
                session.setSpeed(s);
              }}
            />
            <SiltToasts data={data} nodes={session.city.nodes} onDispatch={dispatch} />
            {notice && <p className="glass px-3 py-1 text-xs text-amber-300">{notice}</p>}
          </>
        )}

        <div
          className={`flex min-h-0 w-full flex-1 flex-col items-center ${
            phase === "briefing" && preview !== "running" ? "justify-center" : phase === "results" && !inspecting ? "justify-center" : "justify-end"
          }`}
        >
          {phase === "briefing" && (
            <Briefing
              scenario={session.scenario}
              preview={preview}
              data={data}
              onStart={() => toBuild()}
              onPreview={startPreview}
              onBack={stopPreview}
            />
          )}
          {phase === "build" && (
            <Dock
              tool={tool}
              budget={data.budgetRemaining}
              canUndo={history.length > 0}
              canClear={data.interventions.length > 0}
              hint={hint}
              onTool={(kind) => {
                setTool(kind);
                setHover(null);
              }}
              onUndo={() => {
                session.setWorks(history[history.length - 1]);
                setHistory((h) => h.slice(0, -1));
                refresh();
              }}
              onClear={() =>
                commit(() => {
                  session.setWorks([]);
                  return null;
                })
              }
              onRun={run}
            />
          )}
          {phase === "results" &&
            (inspecting ? (
              <div className="glass pointer-events-auto flex items-center gap-3 px-3 py-2 text-xs text-slate-200">
                <span>
                  <b className="text-rose-400">Left / top:</b> ₹0 spent. <b className="text-emerald-400">Right / bottom:</b>{" "}
                  your plan.
                </span>
                <button className="btn-primary" onClick={() => setInspecting(false)}>
                  Back to scorecard
                </button>
              </div>
            ) : (
              <Scorecard
                data={data}
                scenario={session.scenario}
                advice={advice}
                onRetry={() => toBuild()}
                onNext={() => {
                  session.setWorks([]);
                  setHistory([]);
                  toBuild(session.scenarioId === "ward-a" ? "ward-b" : "ward-a");
                }}
                onInspect={() => setInspecting(true)}
              />
            ))}
        </div>

        <button
          className="pointer-events-auto cursor-pointer self-start text-[10px] text-slate-300 underline-offset-2 hover:underline"
          onClick={() => setSources(true)}
        >
          © OpenStreetMap contributors · Sources and estimates
        </button>
      </div>

      {phase !== "briefing" && (phase !== "results" || inspecting) && (
        <div className="pointer-events-none absolute top-1/2 right-2 z-10 -translate-y-1/2 max-sm:top-[55%] sm:right-3">
          <ViewSwitcher view={view} onView={setView} onHome={() => setHome((n) => n + 1)} />
        </div>
      )}
      {sources && (
        <div className="absolute inset-0 z-30">
          <SourcesCard onClose={() => setSources(false)} />
        </div>
      )}
    </main>
  );
}
