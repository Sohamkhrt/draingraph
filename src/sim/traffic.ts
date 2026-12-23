/** Illustrative traffic on the real streets. Cars crawl, turn back at water, and stall when it gets too deep. */
import { PASSABLE_DEPTH } from "./access";
import { seededRandom } from "./ward";
import type { City } from "./types";

export const VEHICLES = 260;
/** Crawling storm traffic, m/s. */
const SPEED = 1.1;
/** Share of drivers who try to push through deep water. */
const RISK = 0.3;
const BUSY: Record<string, number> = { trunk: 6, primary: 4, secondary: 4, tertiary: 3 };

export interface Traffic {
  street: Int32Array;
  /** Metres travelled from the entry end. */
  along: Float32Array;
  /** 1 when driving from corner a to corner b. */
  forward: Uint8Array;
  stranded: Uint8Array;
  random: () => number;
}

export function createTraffic(city: City): Traffic {
  const random = seededRandom(26072005);
  const weight = city.streets.map((s) => s.length * (BUSY[s.kind] ?? 0.5));
  const total = weight.reduce((a, b) => a + b, 0);
  const traffic: Traffic = {
    street: new Int32Array(VEHICLES),
    along: new Float32Array(VEHICLES),
    forward: new Uint8Array(VEHICLES),
    stranded: new Uint8Array(VEHICLES),
    random,
  };
  for (let v = 0; v < VEHICLES; v++) {
    let pick = random() * total;
    let street = 0;
    while (street < weight.length - 1 && pick > weight[street]) pick -= weight[street++];
    traffic.street[v] = street;
    traffic.along[v] = random() * city.streets[street].length;
    traffic.forward[v] = random() < 0.5 ? 1 : 0;
  }
  return traffic;
}

const linkCache = new WeakMap<City, number[][]>();
function streetsAt(city: City): number[][] {
  let links = linkCache.get(city);
  if (!links) {
    links = city.corners.map(() => []);
    city.streets.forEach((s, i) => {
      links![s.a].push(i);
      links![s.b].push(i);
    });
    linkCache.set(city, links);
  }
  return links;
}

function cellOf(city: City, t: Traffic, v: number): number {
  const s = city.streets[t.street[v]];
  const at = Math.floor((t.along[v] / s.length) * s.cells.length);
  const i = Math.min(s.cells.length - 1, Math.max(0, at));
  return s.cells[t.forward[v] ? i : s.cells.length - 1 - i];
}

export function stepTraffic(city: City, t: Traffic, depth: Float32Array, raised: Uint8Array, dt: number) {
  const links = streetsAt(city);
  for (let v = 0; v < VEHICLES; v++) {
    const here = cellOf(city, t, v);
    if (t.stranded[v]) {
      // The engine has flooded; the car only moves again once the water has gone.
      if (depth[here] < 0.1) t.stranded[v] = 0;
      continue;
    }
    if (depth[here] > PASSABLE_DEPTH && !raised[here]) {
      t.stranded[v] = 1;
      continue;
    }
    t.along[v] += SPEED * dt;
    const street = city.streets[t.street[v]];
    if (t.along[v] >= street.length) {
      const corner = t.forward[v] ? street.b : street.a;
      const options = links[corner].filter((s) => s !== t.street[v]);
      let next = t.street[v];
      let best = 0;
      for (const s of options) {
        const score = t.random() * (BUSY[city.streets[s].kind] ?? 0.5);
        if (score > best) {
          best = score;
          next = s;
        }
      }
      t.street[v] = next;
      t.forward[v] = city.streets[next].a === corner ? 1 : 0;
      t.along[v] = 0;
    }
    const ahead = cellOf(city, t, v);
    if (ahead !== here && depth[ahead] > PASSABLE_DEPTH && !raised[ahead] && t.random() > RISK) {
      const length = city.streets[t.street[v]].length;
      t.forward[v] ^= 1;
      t.along[v] = Math.max(0, length - t.along[v]);
    }
  }
}

export const strandedCount = (t: Traffic) => t.stranded.reduce((s, v) => s + v, 0);
