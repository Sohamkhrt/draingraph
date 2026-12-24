"use client";

import { useCallback, useEffect, useState } from "react";
import { INTERVENTION_INFO } from "@/sim/interventions";
import { FORECAST_SECONDS } from "@/sim/optimizer";
import type { Session, Snapshot } from "@/sim/session";
import type { Blockages, Intervention } from "@/sim/types";
import type { Shot } from "./scene/CameraMove";

/** A badly kept trunk line along Dr Ambedkar Road. Shared by the opening story and the demo. */
export const CHOKED: Blockages = {
  M06: 0.85,
  M05: 0.8,
  M04: 0.7,
  M07: 0.6,
  M03: 0.5,
  M08: 0.5,
  M16: 0.4,
};

const RAISED: Intervention[] = ["M05", "M06", "M07"].map((target) => ({
  kind: "lifeline",
  target,
  cost: INTERVENTION_INFO.lifeline.cost,
}));

type Beat = "storm" | "ambulance" | "stuck" | "fix" | "result";

interface Scene {
  shot: Shot;
  compare: boolean;
  /** Shortest time on screen, ms. */
  hold: number;
  next: Beat | null;
}

const SCENES: Record<Beat, Scene> = {
  storm: { shot: "street", compare: false, hold: 2600, next: "ambulance" },
  ambulance: { shot: "street", compare: false, hold: 2400, next: "stuck" },
  stuck: { shot: "street", compare: false, hold: 3600, next: "fix" },
  fix: { shot: "route", compare: true, hold: 7000, next: "result" },
  result: { shot: "route", compare: true, hold: 0, next: null },
};

export interface IntroView {
  beat: Beat;
  shot: Shot;
  compare: boolean;
}

/** The whole pitch in about 20 seconds, with no clicks. Starts when `ready` turns true. */
export function useIntro(session: Session, data: Snapshot, ready: boolean) {
  const [beat, setBeat] = useState<Beat | null>("storm");
  const [held, setHeld] = useState<Beat | null>(null);

  const open = useCallback(() => {
    session.configure({ storm: "july2005", playing: true, speed: 2, holdAt: null });
    session.restore({ interventions: [], injected: CHOKED, blockages: CHOKED });
  }, [session]);

  // Start from a dry street once the scene is on screen.
  useEffect(() => {
    if (ready) open();
  }, [ready, open]);

  useEffect(() => {
    if (!ready || !beat || !SCENES[beat].next) return;
    const timer = setTimeout(() => setHeld(beat), SCENES[beat].hold);
    return () => clearTimeout(timer);
  }, [ready, beat]);

  // Each line waits for the simulation to show what it says.
  const happened =
    beat === "ambulance"
      ? data.access.cutAt !== null
      : beat === "fix"
        ? data.timeSeconds >= FORECAST_SECONDS
        : true;
  const next = beat && held === beat && happened ? SCENES[beat].next : null;
  useEffect(() => {
    if (!next) return;
    if (next === "fix") {
      session.setWorks(RAISED);
      session.reset();
      session.configure({ speed: 8, holdAt: FORECAST_SECONDS });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the simulation clock
    setBeat(next);
  }, [next, session]);

  const replay = () => {
    open();
    setHeld(null);
    setBeat("storm");
  };
  /** Leaves the story with the same choked drains and an untouched budget. */
  const leave = () => {
    open();
    setBeat(null);
  };

  const intro: IntroView | null = beat && {
    beat,
    shot: SCENES[beat].shot,
    compare: SCENES[beat].compare,
  };
  return { intro, replay, leave };
}
