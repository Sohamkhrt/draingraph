/** Runs the two planners off the main thread so the 3D view never stutters. */
import { generateCity } from "./cityGenerator";
import { planDesilting } from "./optimizer";
import type { PlannerMessage, PlannerRequest } from "./plannerClient";
import { recommendWorks } from "./recommender";

const send = (message: PlannerMessage) => self.postMessage(message);

self.onmessage = ({ data }: MessageEvent<PlannerRequest>) => {
  const { kind, interventions, blockages, rain } = data;
  const city = generateCity();
  if (kind === "desilt") {
    const job = planDesilting(city, interventions, blockages, rain);
    let next = job.next();
    for (; !next.done; next = job.next()) send({ type: "progress", value: next.value });
    send({ type: "desilt", plan: next.value });
  } else {
    const job = recommendWorks(city, interventions, blockages, rain);
    let next = job.next();
    for (; !next.done; next = job.next()) send({ type: "progress", value: next.value });
    send({ type: "budget", plan: next.value });
  }
};
