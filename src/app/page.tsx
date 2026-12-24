"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import GameHUD, { type GameMode } from "@/components/GameHUD";
import { useIntro } from "@/components/useIntro";
import type { Shot } from "@/components/scene/CameraMove";
import type { Pick, ViewMode } from "@/components/scene/shared";
import { useGuidedDemo, type Controls, type Stage } from "@/components/useGuidedDemo";
import { seededRandom } from "@/sim/ward";
import { RUNOFF_C } from "@/sim/hydrology";
import { INTERVENTION_INFO } from "@/sim/interventions";
import type { DispatchPlan } from "@/sim/optimizer";
import { startPlanner, type PlannerRequest } from "@/sim/plannerClient";
import type { BudgetPlan } from "@/sim/recommender";
import { JULY_2005, Session, type Storm } from "@/sim/session";
import type { Blockages, InterventionKind, Surface } from "@/sim/types";

const CityScene = dynamic(() => import("@/components/CityScene"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-slate-300">Building the ward…</p>,
});

const HUD_INTERVAL_MS = 200;

const SURFACE_NAMES: Record<Surface, string> = {
  park: "Park",
  residential: "Homes",
  commercial: "Shops and offices",
  road: "Road",
  rail: "Railway",
  open: "Open ground",
};

function describe(session: Session, pick: Pick | null): string {
  if (!pick) return "";
  if (pick.type === "node") {
    const i = session.city.nodes.findIndex((n) => n.id === pick.id);
    const node = session.city.nodes[i];
    const state = session.state.nodes[i];
    return `${node.id} ${node.name}: load ${Math.round(state.load * 100)}%, silt ${Math.round(
      (session.blockages[node.id] ?? 0) * 100,
    )}%`;
  }
  if (pick.type === "edge") {
    const edge = session.city.edges.find((e) => e.id === pick.id)!;
    return `Pipe ${edge.from} → ${edge.to}: design ${edge.maxCapacity} m³/s`;
  }
  const cell = session.city.cells[pick.index];
  return `${SURFACE_NAMES[cell.surface]} · C=${RUNOFF_C[cell.surface]} · ground ${cell.terrainHeight.toFixed(
    1,
  )} m · water ${(session.state.waterDepth[pick.index] * 100).toFixed(0)} cm`;
}

export default function Home() {
  const [session] = useState(() => {
    const s = new Session();
    s.configure({ storm: "july2005", speed: 2 });
    return s;
  });
  const [data, setData] = useState(() => session.snapshot());
  const [controls, setControls] = useState({ rain: JULY_2005.firstHour, storm: "july2005" as Storm, playing: true, speed: 2 });
  const [mode, setMode] = useState<GameMode>("plan");
  const [view, setView] = useState<ViewMode>("standard");
  const [tool, setTool] = useState<InterventionKind>("lifeline");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Pick | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [plan, setPlan] = useState<DispatchPlan | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [budgetPlan, setBudgetPlan] = useState<BudgetPlan | null>(null);
  const [budgetProgress, setBudgetProgress] = useState<number | null>(null);
  const [comparing, setComparing] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  /** Abandons a planner run that is no longer wanted. */
  const cancelJob = useRef<() => void>(() => {});
  const siltSeed = useRef(11);

  const refresh = useCallback(() => setData(session.snapshot()), [session]);

  // Simulation loop: fixed-step physics every frame, throttled React updates.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let lastHud = last;
    const loop = (now: number) => {
      session.advance((now - last) / 1000);
      last = now;
      if (now - lastHud >= HUD_INTERVAL_MS) {
        lastHud = now;
        refresh();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [session, refresh]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const update = useCallback(
    ({ holdAt, ...next }: Partial<Controls>) => {
      session.configure({ ...next, holdAt });
      setControls((c) => ({ ...c, ...next }));
      refresh();
    },
    [session, refresh],
  );

  const discardPlan = useCallback(() => {
    cancelJob.current();
    setPlan(null);
    setProgress(null);
    setBudgetPlan(null);
    setBudgetProgress(null);
  }, []);

  const showStage = useCallback(
    (stage: Stage) => {
      discardPlan();
      setMode(stage.mode);
      setView(stage.view);
      setComparing(stage.compare);
      setPlan(stage.plan);
      setShot(stage.shot);
      setSelected(null);
    },
    [discardPlan],
  );

  const { demo, start: startDemo } = useGuidedDemo({
    session,
    data,
    controls,
    onControls: update,
    onStage: showStage,
  });

  const { intro, replay, leave } = useIntro(session, data, ready);
  const leaveIntro = () => {
    leave();
    setShot("route");
    refresh();
  };

  const changeSilt = (change: () => void) => {
    discardPlan();
    change();
    refresh();
  };

  const onPick = (pick: Pick) => {
    if (intro || demo || comparing) return;
    if (mode === "operate") {
      if (pick.type === "node") setSelected(pick.id);
      return;
    }
    const wanted = INTERVENTION_INFO[tool].target;
    const target =
      wanted === "tile" && pick.type === "cell"
        ? String(pick.index)
        : pick.type !== "cell" && wanted === pick.type
          ? pick.id
          : null;
    if (target === null) return;
    // Clicking anywhere inside an existing patch removes it.
    const existing = wanted === "tile" ? session.workCovering(tool, Number(target)) : null;
    const problem = session.toggleWork(tool, existing ?? target);
    setNotice(problem);
    discardPlan();
    refresh();
  };

  const runPlanner = (kind: PlannerRequest["kind"]) => {
    discardPlan();
    const report = kind === "desilt" ? setProgress : setBudgetProgress;
    report(0);
    cancelJob.current = startPlanner(
      {
        kind,
        interventions: session.interventions,
        blockages: session.blockages,
        rain: controls.storm === "july2005" ? JULY_2005.firstHour : controls.rain || 50,
      },
      (message) => {
        if (message.type === "progress") {
          report(message.value);
          return;
        }
        report(null);
        if (message.type === "budget") setBudgetPlan(message.plan);
        else {
          setPlan(message.plan);
          if (message.plan.items.length) setView("network");
        }
      },
      () => {
        report(null);
        setNotice("The planner stopped unexpectedly. Please try again.");
      },
    );
  };

  const buildPlan = () => {
    if (!budgetPlan) return;
    session.setWorks([...session.interventions, ...budgetPlan.works.map((w) => w.work)]);
    session.reset();
    discardPlan();
    setView("standard");
    setComparing(true);
    refresh();
  };

  const randomSilt = () =>
    changeSilt(() => {
      const rand = seededRandom(siltSeed.current++);
      const map: Blockages = {};
      const candidates = session.city.nodes.filter((n) => !n.isOutfall);
      // Always choke the low point so the stress test has something to find.
      map.M06 = 0.6 + Math.round(rand() * 6) * 0.05;
      while (Object.keys(map).length < 7) {
        const node = candidates[Math.floor(rand() * candidates.length)];
        map[node.id] ??= 0.3 + Math.round(rand() * 12) * 0.05;
      }
      session.setBlockages(map);
    });

  const ranks = Object.fromEntries((plan?.items ?? []).map((item, i) => [item.nodeId, i + 1]));
  const node = session.city.nodes.find((n) => n.id === selected);
  // The split view is look-only: a click there has no single ward to act on.
  const target = intro || demo || comparing ? "none" : mode === "operate" ? "node" : INTERVENTION_INFO[tool].target;
  const hint = comparing
    ? "Same storm on both sides. Close Before / After to place works again."
    : describe(session, hovered) ||
      (mode === "plan"
        ? `${INTERVENTION_INFO[tool].blurb} Click a ${
            target === "edge" ? "pipe" : target === "node" ? "marker" : "tile"
          }; click again to remove.`
        : "Click a manhole to choke it, then Optimize Desilting.");

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <CityScene
        session={session}
        view={view}
        target={target}
        showMarkers={mode === "operate" || (INTERVENTION_INFO[tool].target === "node" && !demo && !intro)}
        showTags={mode === "operate" || view === "network"}
        comparing={intro ? intro.compare : comparing}
        shot={intro ? intro.shot : shot}
        direct={intro !== null}
        onReady={onReady}
        selectedNode={selected}
        ranks={ranks}
        interventions={data.interventions}
        onPick={onPick}
        onHover={setHovered}
      />
      <GameHUD
        data={data}
        mode={mode}
        view={view}
        tool={tool}
        {...controls}
        hint={hint}
        notice={notice}
        selected={
          node ? { id: node.id, name: node.name, blockage: data.blockages[node.id] ?? 0 } : null
        }
        plan={plan}
        progress={progress}
        budgetPlan={budgetPlan}
        budgetProgress={budgetProgress}
        comparing={comparing}
        demo={demo}
        intro={ready ? intro : null}
        onMode={(next) => {
          setMode(next);
          if (next === "plan") setSelected(null);
          discardPlan();
        }}
        onView={setView}
        onTool={(next) => {
          setTool(next);
          setComparing(false);
          // Culverts live underground, so show the pipes.
          if (next === "culvert") setView("network");
        }}
        onRain={(rain) => update({ rain, storm: "steady" })}
        onStorm={() => {
          update({ rain: JULY_2005.firstHour, storm: "july2005" });
          session.reset();
          refresh();
        }}
        onPlaying={(playing) => update({ playing })}
        onSpeed={(speed) => update({ speed })}
        onReset={() => {
          session.reset();
          refresh();
        }}
        onClearWorks={() => changeSilt(() => session.setWorks([]))}
        onBlockage={(id, value) => changeSilt(() => session.setBlockage(id, value))}
        onCloseSelected={() => setSelected(null)}
        onRandomSilt={randomSilt}
        onClearSilt={() => changeSilt(() => session.setBlockages({}))}
        onOptimize={() => runPlanner("desilt")}
        onDispatch={() => {
          session.desilt(plan?.items.map((i) => i.nodeId) ?? []);
          refresh();
        }}
        onClosePlan={discardPlan}
        onSuggest={() => runPlanner("budget")}
        onBuildPlan={buildPlan}
        onCloseBudget={discardPlan}
        onComparing={setComparing}
        onDemo={() => {
          if (intro) leaveIntro();
          startDemo();
        }}
        onExplore={() => {
          leaveIntro();
        }}
        onReplayIntro={replay}
      />
    </main>
  );
}
