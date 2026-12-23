"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BUDGET } from "@/sim/interventions";
import type { DispatchPlan } from "@/sim/optimizer";
import { FORECAST_SECONDS } from "@/sim/optimizer";
import { startPlanner } from "@/sim/plannerClient";
import type { BudgetPlan } from "@/sim/recommender";
import type { SavedSession, Session, Snapshot } from "@/sim/session";
import type { Blockages } from "@/sim/types";
import { rupees } from "./hud/format";
import type { GameMode } from "./GameHUD";
import type { ViewMode } from "./scene/shared";

const RAIN = 90;
/** Silt used by the demo: a badly kept trunk line. */
const SILT: Blockages = {
  M08: 0.85,
  M14: 0.75,
  M15: 0.7,
  M05: 0.6,
  M13: 0.5,
  M02: 0.45,
  M10: 0.4,
};
const STEPS = 6;

/** What the demo asks the page to show. */
export interface Stage {
  mode: GameMode;
  view: ViewMode;
  compare: boolean;
  plan: DispatchPlan | null;
}

export interface Controls {
  rain: number;
  playing: boolean;
  speed: number;
  holdAt: number | null;
}

export interface DemoView {
  index: number;
  count: number;
  title: string;
  body: string;
  ready: boolean;
  nextLabel: string;
  waitLabel: string;
  onNext: () => void;
  onExit: () => void;
}

export function useGuidedDemo({
  session,
  data,
  controls,
  onControls,
  onStage,
}: {
  session: Session;
  data: Snapshot;
  controls: { rain: number; playing: boolean; speed: number };
  onControls: (next: Partial<Controls>) => void;
  onStage: (stage: Stage) => void;
}): { demo: DemoView | null; start: () => void } {
  const [step, setStep] = useState<number | null>(null);
  const [dispatch, setDispatch] = useState<DispatchPlan | null>(null);
  const [budget, setBudget] = useState<BudgetPlan | null>(null);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const saved = useRef<{ city: SavedSession; controls: typeof controls } | null>(null);
  const cancel = useRef<() => void>(() => {});

  useEffect(() => () => cancel.current(), []);

  const start = useCallback(() => {
    cancel.current();
    saved.current = { city: session.save(), controls };
    setDispatch(null);
    setBudget(null);
    setProgress(0);
    setFailed(false);
    session.restore({ interventions: [], injected: {}, blockages: {} });
    onControls({ rain: RAIN, playing: true, speed: 2, holdAt: null });
    onStage({ mode: "operate", view: "standard", compare: false, plan: null });
    setStep(0);

    // Work both plans out in the background while the first steps play.
    const fail = () => setFailed(true);
    cancel.current = startPlanner(
      { kind: "desilt", interventions: [], blockages: SILT, rain: RAIN },
      (message) => {
        if (message.type !== "desilt") return;
        setDispatch(message.plan);
        const cleared = { ...SILT };
        for (const item of message.plan.items) cleared[item.nodeId] = 0;
        cancel.current = startPlanner(
          { kind: "budget", interventions: [], blockages: cleared, rain: RAIN },
          (next) => {
            if (next.type === "progress") setProgress(next.value);
            else if (next.type === "budget") setBudget(next.plan);
          },
          fail,
        );
      },
      fail,
    );
  }, [session, controls, onControls, onStage]);

  const exit = () => {
    cancel.current();
    if (saved.current) {
      session.restore(saved.current.city);
      onControls({ ...saved.current.controls, playing: true, holdAt: null });
    }
    onStage({ mode: "plan", view: "standard", compare: false, plan: null });
    setStep(null);
  };

  if (step === null) return { demo: null, start };

  const next = () => {
    const to = step + 1;
    if (to === 1) {
      session.setBlockages(SILT);
      onStage({ mode: "operate", view: "network", compare: false, plan: null });
    } else if (to === 2) {
      onStage({ mode: "operate", view: "network", compare: false, plan: dispatch });
    } else if (to === 3 && dispatch) {
      session.desilt(dispatch.items.map((i) => i.nodeId));
      session.reset();
      onControls({ speed: 4, holdAt: FORECAST_SECONDS });
      onStage({ mode: "operate", view: "standard", compare: true, plan: null });
    } else if (to === 4 && budget) {
      session.setWorks(budget.works.map((w) => w.work));
      session.reset();
      onStage({ mode: "plan", view: "standard", compare: true, plan: null });
    } else if (to >= STEPS) {
      exit();
      return;
    }
    onControls({}); // refresh the HUD straight away
    setStep(to);
  };

  const t = data.timeSeconds;
  const replayed = t >= FORECAST_SECONDS;
  const drop = (was: number, now: number) => (was > 0 ? Math.round((100 * (was - now)) / was) : 0);
  const waterDrop = drop(data.before.floodedVolume, data.floodedVolume);

  const steps: Pick<DemoView, "title" | "body" | "ready" | "waitLabel">[] = [
    {
      title: "A cloudburst hits the ward",
      body: `${RAIN} mm of rain an hour is falling on 4 km² of city. Watch it run downhill and collect at Central Junction, the low point where two main roads cross.`,
      ready: t >= 600,
      waitLabel: "Rain falling…",
    },
    {
      title: "Now the drains are choked",
      body: "Silt and plastic block seven manholes. Red pipes are overloaded, and water they can't carry comes back up onto the street.",
      ready: dispatch !== null && t >= 1200,
      waitLabel: "Water rising…",
    },
    {
      title: "Which drains should crews clear first?",
      body: dispatch
        ? `DrainGraph re-ran the storm with each drain cleared in turn. ${dispatch.items[0]?.name} comes first. The top five are numbered on the map.`
        : "",
      ready: true,
      waitLabel: "",
    },
    {
      title: replayed ? `Five drains cleared: ${waterDrop}% less flood water` : "Same storm, replayed",
      body: replayed
        ? "On the left nothing was done. On the right, crews cleared the five drains before the storm."
        : "Left: nothing done. Right: crews cleared the five drains. Both start dry and get identical rain.",
      ready: replayed && budget !== null,
      waitLabel: replayed ? `Planning works… ${Math.round(progress * 100)}%` : "Replaying storm…",
    },
    {
      title:
        replayed && budget
          ? `Add ${rupees(budget.cost)} of works: ${waterDrop}% less flood water`
          : "Now spend the budget",
      body: budget
        ? `The planner picked ${budget.works.length} works that prevent the most damage per rupee.${
            replayed
              ? ` Estimated damage falls from ${rupees(data.before.damage)} to ${rupees(data.damage)}.`
              : ""
          }`
        : "",
      ready: replayed,
      waitLabel: "Replaying storm…",
    },
    {
      title: "Your turn",
      body: `Can you do better? Place works in Plan & Design, choke drains in Operate & Fix, and use Before / After to check your plan. You have ${rupees(BUDGET)} to spend.`,
      ready: true,
      waitLabel: "",
    },
  ];

  const current = steps[step];
  return {
    start,
    demo: {
      index: step,
      count: STEPS,
      ...current,
      ...(failed && !current.ready
        ? { waitLabel: "Planner failed. Exit and try again." }
        : {}),
      nextLabel: step === STEPS - 1 ? "Start planning" : "Next",
      onNext: next,
      onExit: exit,
    },
  };
}
