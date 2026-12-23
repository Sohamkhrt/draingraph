/** Can an ambulance still reach KEM Hospital by street? Shortest dry route over the real road graph. */
import type { City } from "./types";

/** Water deeper than this stops an ambulance, m. */
export const PASSABLE_DEPTH = 0.3;
/** Average speed on wet city streets, m/s (20 km/h). */
const SPEED = 20 / 3.6;

export interface Place {
  name: string;
  x: number;
  z: number;
}
/** Metres from the ward centre (x east, z south). */
export const PATIENT: Place = { name: "Hindmata", x: -60, z: 50 };
export const HOSPITAL: Place = { name: "KEM Hospital", x: 105, z: 555 };

export interface Route {
  points: [number, number][];
  metres: number;
  minutes: number;
}

export class AccessMap {
  readonly from: number;
  readonly to: number;
  /** The way there on a dry day. */
  readonly dry: Route;
  private readonly links: { street: number; to: number }[][];

  constructor(
    private readonly city: City,
    from: Place = PATIENT,
    to: Place = HOSPITAL,
  ) {
    this.links = city.corners.map(() => []);
    city.streets.forEach((s, street) => {
      this.links[s.a].push({ street, to: s.b });
      this.links[s.b].push({ street, to: s.a });
    });
    this.from = this.nearest(from);
    this.to = this.nearest(to);
    this.dry = this.route(null)!;
  }

  private nearest({ x, z }: Place): number {
    let best = 0;
    this.city.corners.forEach(([cx, cz], i) => {
      const [bx, bz] = this.city.corners[best];
      if (Math.hypot(cx - x, cz - z) < Math.hypot(bx - x, bz - z)) best = i;
    });
    return best;
  }

  /** Shortest route that stays out of deep water, or null when the hospital is cut off. */
  route(depth: Float32Array | null, raised?: Uint8Array): Route | null {
    const { streets, corners } = this.city;
    const dist = new Float64Array(corners.length).fill(Infinity);
    const via = new Int32Array(corners.length).fill(-1);
    const done = new Uint8Array(corners.length);
    dist[this.from] = 0;
    for (;;) {
      let at = -1;
      for (let i = 0; i < dist.length; i++) {
        if (!done[i] && dist[i] < Infinity && (at < 0 || dist[i] < dist[at])) at = i;
      }
      if (at < 0) return null;
      if (at === this.to) break;
      done[at] = 1;
      for (const link of this.links[at]) {
        const street = streets[link.street];
        const length = dist[at] + street.length;
        if (length >= dist[link.to]) continue;
        if (depth && street.cells.some((c) => depth[c] > PASSABLE_DEPTH && !raised?.[c])) continue;
        dist[link.to] = length;
        via[link.to] = link.street;
      }
    }
    const points: [number, number][] = [];
    for (let at = this.to; at !== this.from; ) {
      const s = streets[via[at]];
      const forward = s.b === at;
      points.push(...(forward ? [...s.points].reverse() : s.points));
      at = forward ? s.a : s.b;
    }
    points.reverse();
    const metres = dist[this.to];
    return { points, metres, minutes: metres / SPEED / 60 };
  }
}
