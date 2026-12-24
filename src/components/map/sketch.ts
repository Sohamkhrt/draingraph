/** Pen strokes that wobble like a hand drew them. Seeded, so the map looks the same every time. */
import { seededRandom } from "@/sim/ward";

export const INK = "#22303f";
export const PAPER = "#fbfaf4";

export type Ctx = CanvasRenderingContext2D;
export type Point = [number, number];

export function pen(seed: number) {
  const random = seededRandom(seed);
  const jitter = (amount: number) => (random() - 0.5) * 2 * amount;

  /** A path through `points` that bows a little between them. */
  function path(c: Ctx, points: Point[], wobble: number, close = false) {
    const all = close ? [...points, points[0]] : points;
    c.beginPath();
    c.moveTo(all[0][0] + jitter(wobble), all[0][1] + jitter(wobble));
    for (let i = 1; i < all.length; i++) {
      const [x0, y0] = all[i - 1];
      const [x1, y1] = all[i];
      c.quadraticCurveTo(
        (x0 + x1) / 2 + jitter(wobble * 1.5),
        (y0 + y1) / 2 + jitter(wobble * 1.5),
        x1 + jitter(wobble),
        y1 + jitter(wobble),
      );
    }
  }

  function circle(c: Ctx, x: number, y: number, r: number, wobble: number) {
    const points: Point[] = [];
    // Overshoots the start, the way a quick circle does.
    for (let a = 0; a <= 7.2; a += 0.9) points.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    path(c, points, wobble);
  }

  /** Diagonal shading inside the current clip. */
  function hatch(c: Ctx, x: number, y: number, w: number, h: number, gap: number) {
    for (let d = gap; d < w + h; d += gap) {
      path(c, [[x + d, y], [x + d - h, y + h]], gap * 0.12);
      c.stroke();
    }
  }

  return { random, jitter, path, circle, hatch };
}
