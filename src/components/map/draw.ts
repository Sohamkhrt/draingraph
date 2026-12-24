/** The paper map: a still drawing of Hindmata, plus water, rain and what the player adds. */
import { PATCH_RADIUS } from "@/sim/interventions";
import type { City, Intervention } from "@/sim/types";
import { CELL_METRES, GRID_SIZE, WARD_METRES } from "@/sim/ward";
import { scene } from "./sceneData";
import { INK, PAPER, pen, type Ctx, type Point } from "./sketch";

export const COLOURS = { bioswale: "#2f8a4c", culvert: "#d9731a", tank: "#6d4fa8", alert: "#c8362f" };

/** Metres from the ward centre that must stay on screen: every build site is inside. */
const FOCUS = { x: -10, z: 130, size: 940 };

export interface View {
  width: number;
  height: number;
  /** Pixels per metre. */
  scale: number;
  dx: number;
  dy: number;
}

export function fit(width: number, height: number): View {
  const scale = Math.min(width, height) / FOCUS.size;
  return { width, height, scale, dx: width / 2 - FOCUS.x * scale, dy: height / 2 - FOCUS.z * scale };
}

export const metres = (cell: number) => (cell + 0.5) * CELL_METRES - WARD_METRES / 2;

export const project = (view: View, x: number, z: number): Point => [
  x * view.scale + view.dx,
  z * view.scale + view.dy,
];

const nodeAt = (view: View, city: City, id: string) => {
  const node = city.nodes.find((n) => n.id === id)!;
  return project(view, metres(node.x), metres(node.z));
};

/** Where a build site or drain sits on screen. */
export function siteAt(view: View, city: City, target: string): Point {
  if (target.includes("-")) {
    const [a, b] = target.split("-").map((id) => nodeAt(view, city, id));
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  if (target.startsWith("M")) return nodeAt(view, city, target);
  const cell = city.cells[Number(target)];
  return project(view, metres(cell.x), metres(cell.z));
}

const LABELS: [string, number, number][] = [
  ["Hindmata", -190, -215],
  ["Parel TT", -330, 320],
  ["Dadar", 120, -330],
  ["KEM Hospital", 120, 575],
  ["Naigaon", 330, -30],
];

export function drawCity(c: Ctx, view: View) {
  const p = pen(7);
  const to = (points: [number, number][]) => points.map(([x, z]) => project(view, x, z));
  const s = view.scale;
  c.fillStyle = PAPER;
  c.fillRect(0, 0, view.width, view.height);
  c.lineJoin = c.lineCap = "round";

  for (const green of scene.greens) {
    const points = to(green);
    const xs = points.map((q) => q[0]);
    const ys = points.map((q) => q[1]);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    c.save();
    p.path(c, points, 1.5, true);
    c.fillStyle = "#e3efd9";
    c.fill();
    c.clip();
    c.strokeStyle = "#9dbf8c";
    c.lineWidth = 1;
    p.hatch(c, x, y, Math.max(...xs) - x, Math.max(...ys) - y, 9);
    c.restore();
  }

  c.lineWidth = 0.8;
  c.strokeStyle = "rgba(34,48,63,0.34)";
  c.fillStyle = "#f0ece1";
  for (const b of scene.buildings) {
    const points: Point[] = [];
    for (let i = 1; i < b.length; i += 2) points.push(project(view, b[i], b[i + 1]));
    const [x, y] = points[0];
    if (x < -60 || y < -60 || x > view.width + 60 || y > view.height + 60) continue;
    p.path(c, points, 0.7, true);
    c.fill();
    c.stroke();
  }

  // Streets are a pencil outline with the middle rubbed out.
  const major = scene.roads.filter((r) => r.w >= 8);
  for (const [colour, edge] of [["rgba(34,48,63,0.6)", 2.2], [PAPER, 0]] as const) {
    c.strokeStyle = colour;
    for (const road of major) {
      c.lineWidth = Math.max(2.5, road.w * s * 1.1) + edge;
      p.path(c, to(road.p), edge ? 0.9 : 0);
      c.stroke();
    }
  }

  c.strokeStyle = "rgba(34,48,63,0.65)";
  c.lineWidth = 1.2;
  c.setLineDash([7, 4]);
  for (const rail of scene.rails) {
    p.path(c, to(rail), 0.6);
    c.stroke();
  }
  c.setLineDash([]);
}

export function drawLabels(c: Ctx, view: View) {
  const size = Math.max(14, Math.min(22, view.width / 32));
  c.font = `${size}px "Patrick Hand", cursive`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = 5;
  c.strokeStyle = PAPER;
  c.fillStyle = INK;
  for (const [text, x, z] of LABELS) {
    const [px, py] = project(view, x, z);
    c.strokeText(text, px, py);
    c.fillText(text, px, py);
  }
}

/** A watercolour wash: one pixel per cell, scaled up and smoothed. */
export function drawWater(c: Ctx, view: View, wash: HTMLCanvasElement, depth: Float32Array) {
  const w = wash.getContext("2d")!;
  const image = w.createImageData(GRID_SIZE, GRID_SIZE);
  for (let i = 0; i < depth.length; i++) {
    const d = depth[i];
    if (d < 0.04) continue;
    const deep = Math.min(1, d / 0.8);
    image.data[i * 4] = 70 - 50 * deep;
    image.data[i * 4 + 1] = 150 - 80 * deep;
    image.data[i * 4 + 2] = 215 - 55 * deep;
    image.data[i * 4 + 3] = 90 + 140 * Math.min(1, d / 0.45);
  }
  w.putImageData(image, 0, 0);
  const [x, y] = project(view, -WARD_METRES / 2, -WARD_METRES / 2);
  const size = WARD_METRES * view.scale;
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  c.drawImage(wash, x, y, size, size);
}

export function drawRain(c: Ctx, view: View, amount: number, time: number) {
  const p = pen(Math.floor(time * 9));
  c.strokeStyle = "rgba(34,48,63,0.4)";
  c.lineWidth = 1;
  c.beginPath();
  const drops = Math.round((amount * view.width * view.height) / 2600);
  for (let i = 0; i < drops; i++) {
    const x = p.random() * view.width;
    const y = p.random() * view.height;
    c.moveTo(x, y);
    c.lineTo(x - 4, y + 13);
  }
  c.stroke();
}

export function drawWork(c: Ctx, view: View, city: City, work: Intervention) {
  const p = pen(11 + work.target.length * 97 + work.target.charCodeAt(work.target.length - 1));
  const colour = COLOURS[work.kind];
  c.strokeStyle = colour;
  c.lineJoin = c.lineCap = "round";
  if (work.kind === "culvert") {
    const [a, b] = work.target.split("-").map((id) => nodeAt(view, city, id));
    c.lineWidth = 7;
    p.path(c, [a, b], 3);
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = INK;
    p.path(c, [a, b], 3);
    c.stroke();
    return;
  }
  const [x, y] = siteAt(view, city, work.target);
  if (work.kind === "tank") {
    const r = Math.max(14, 55 * view.scale);
    p.circle(c, x, y, r, 1.5);
    c.fillStyle = "#e4dcf5";
    c.fill();
    c.save();
    c.clip();
    c.lineWidth = 1.2;
    p.hatch(c, x - r, y - r, 2 * r, 2 * r, 6);
    c.restore();
    c.lineWidth = 3;
    p.circle(c, x, y, r, 1.5);
    c.stroke();
    return;
  }
  const half = (PATCH_RADIUS + 0.5) * CELL_METRES * view.scale;
  p.path(c, [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]], 3, true);
  c.fillStyle = "rgba(167,214,150,0.75)";
  c.fill();
  c.lineWidth = 2;
  c.stroke();
  // Tufts of grass.
  for (let i = 0; i < 7; i++) {
    const gx = x + p.jitter(half * 0.75);
    const gy = y + p.jitter(half * 0.75);
    for (const lean of [-4, 0, 4]) {
      p.path(c, [[gx, gy + 4], [gx + lean, gy - 5]], 1);
      c.stroke();
    }
  }
}

/** Red dashes along a pipe that can't take any more. */
export function drawFullPipe(c: Ctx, view: View, city: City, edgeId: string) {
  const [a, b] = edgeId.split("-").map((id) => nodeAt(view, city, id));
  c.strokeStyle = COLOURS.alert;
  c.lineWidth = 4;
  c.setLineDash([9, 7]);
  pen(5).path(c, [a, b], 2);
  c.stroke();
  c.setLineDash([]);
}

/** A red scribble round a choked drain. */
export function drawClog(c: Ctx, view: View, city: City, nodeId: string, time: number) {
  const [x, y] = nodeAt(view, city, nodeId);
  const p = pen(Math.floor(time * 6));
  c.strokeStyle = COLOURS.alert;
  c.lineWidth = 3;
  p.circle(c, x, y, 19 + 3 * Math.sin(time * 6), 4);
  c.stroke();
  p.circle(c, x, y, 9, 5);
  c.stroke();
}
