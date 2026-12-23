"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BUDGET } from "@/sim/interventions";
import type { DispatchPlan } from "@/sim/optimizer";
import { FORECAST_SECONDS } from "@/sim/optimizer";
import { startPlanner } from "@/sim/plannerClient";
import type { BudgetPlan } from "@/sim/recommender";
import { JULY_2005, type SavedSession, type Session, type Snapshot, type Storm } from "@/sim/session";
import type { Blockages } from "@/sim/types";
import { litres, minutes, rupees, stormClock } from "./hud/format";
import type { GameMode } from "./GameHUD";
import type { Shot } from "./scene/CameraMove";
import type { ViewMode } from "./scene/shared";

const RAIN = JULY_2005.firstHour;
/** Silt used by the demo: a badly kept trunk line along Dr Ambedkar Road. */
const SILT: Blockages = {
  M06: 0.85,
  M05: 0.8,
  M04: 0.7,
  M07: 0.6,
  M03: 0.5,
  M08: 0.5,
  M16: 0.4,
};
const STEPS = 6;

/** What the demo asks the page to show. */
export interface Stage {
  mode: GameMode;
  view: ViewMode;
  compare: boolean;
  plan: DispatchPlan | null;
  shot: Shot | null;
}

export interface Controls {
  rain: number;
  storm: Storm;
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
  controls: Omit<Controls, "holdAt">;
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
    session.restore({ interventions: [], injected: SILT, blockages: SILT });
    onControls({ rain: RAIN, storm: "july2005", playing: true, speed: 1, holdAt: null });
    onStage({ mode: "plan", view: "standard", compare: false, plan: null, shot: "street" });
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
    onStage({ mode: "plan", view: "standard", compare: false, plan: null, shot: null });
    setStep(null);
  };

  if (step === null) return { demo: null, start };

  const next = () => {
    const to = step + 1;
    if (to === 1) {
      onControls({ speed: 2 });
      onStage({ mode: "plan", view: "standard", compare: false, plan: null, shot: "street" });
    } else if (to === 2) {
      onStage({ mode: "operate", view: "network", compare: false, plan: dispatch, shot: "route" });
    } else if (to === 3 && dispatch) {
      session.desilt(dispatch.items.map((i) => i.nodeId));
      session.reset();
      onControls({ speed: 4, holdAt: FORECAST_SECONDS });
      onStage({ mode: "plan", view: "standard", compare: true, plan: null, shot: "route" });
    } else if (to === 4 && budget) {
      session.setWorks(budget.works.map((w) => w.work));
      session.reset();
      onStage({ mode: "plan", view: "standard", compare: true, plan: null, shot: "route" });
    } else if (to >= STEPS) {
      exit();
      return;
    }
    onControls({}); // refresh the HUD straight away
    setStep(to);
  };

  const replayed = data.timeSeconds >= FORECAST_SECONDS;
  const cutAt = (at: number | null) => (at === null ? "" : stormClock(at, "july2005"));
  const { access } = data;
  const before = { ...data.before, ...data.before.access };
  const waterDrop = Math.round(100 * (1 - data.floodedVolume / Math.max(1, before.floodedVolume)));
  const lifelines = budget?.works.filter((w) => w.lifeline).length ?? 0;
  const others = (budget?.works.length ?? 0) - lifelines;

  const steps: Pick<DemoView, "title" | "body" | "ready" | "waitLabel">[] = [
    {
      title: "2:30 pm. The cloudburst reaches Hindmata",
      body: `This is the rain Santacruz recorded on 26 July 2005: ${RAIN} mm in one hour. The drains carry about 25. An ambulance is taking a patient to KEM Hospital, ${access.dryMinutes.toFixed(0)} minutes away on a dry day.`,
      ready: access.cutAt !== null,
      waitLabel: "Water rising…",
    },
    {
      title: `${cutAt(access.cutAt)}. The hospital is cut off`,
      body: `Every street route to KEM is now under 30 cm or more of water. ${litres(data.peopleAffected)} people live in flooded blocks and ${data.vehiclesStranded} vehicles are stranded.`,
      ready: dispatch !== null && data.timeSeconds >= 1500,
      waitLabel: "Testing each drain…",
    },
    {
      title: "Which drains should crews clear first?",
      body: dispatch
        ? `Seven are choked with silt and plastic. DrainGraph re-ran the storm with each one cleared in turn. ${dispatch.items[0]?.name} comes first. The top five are numbered.`
        : "",
      ready: true,
      waitLabel: "",
    },
    {
      title: !replayed
        ? "Same storm, replayed with clean drains"
        : access.cutAt === null
          ? "Clean drains keep the route open"
          : "Clean drains are not enough",
      body: !replayed
        ? "Left: nothing done. Right: crews cleared those five drains before the storm."
        : access.cutAt === null
          ? "On the right, the ambulance reaches KEM all hour."
          : `Flood water falls ${waterDrop}%, but the route still closes at ${cutAt(access.cutAt)} instead of ${cutAt(before.cutAt)}. No drain here was built for this much rain.`,
      ready: replayed && budget !== null,
      waitLabel: replayed ? `Planning works… ${Math.round(progress * 100)}%` : "Replaying storm…",
    },
    {
      title: !replayed
        ? "Now spend the budget"
        : access.cutAt === null
          ? "The ambulance gets through"
          : `Hospital cut off for ${minutes(access.cutSeconds)}, not ${minutes(before.cutSeconds)}`,
      body: budget
        ? replayed
          ? `Left: no way to KEM for ${minutes(before.cutSeconds)} of the hour. Right: ${
              access.cutAt === null ? "the route never closed" : "far less time lost"
            }. Estimated damage falls from ${rupees(before.damage)} to ${rupees(data.damage)}.`
          : `The planner puts the ambulance first: ${lifelines} raised road sections, then ${others} works that prevent the most damage. Cost: ${rupees(budget.cost)} of ${rupees(BUDGET)}.`
        : "",
      ready: replayed,
      waitLabel: "Replaying storm…",
    },
    {
      title: "Your turn",
      body: "Can you keep the route open for less, or save more homes? Place works in Plan & Design, choke drains in Operate & Fix, and check your plan with Before / After.",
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
