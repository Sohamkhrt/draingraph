import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import { CELL_METRES, GRID_SIZE, WARD_METRES } from "@/sim/ward";
import type { City } from "@/sim/types";

export type ViewMode = "standard" | "network" | "zoning";

export type Pick =
  | { type: "cell"; index: number }
  | { type: "node"; id: string }
  | { type: "edge"; id: string };

export interface PickHandlers {
  onPick: (pick: Pick) => void;
  onHover: (pick: Pick | null) => void;
}

/** One world unit is one 20 m cell. Centre of the ward is the origin, x east, z south. */
export const UNIT = 1 / CELL_METRES;
export const HALF = (GRID_SIZE - 1) / 2;
export const SPAN = WARD_METRES * UNIT;
/** Ground and water heights are stretched 2.5 times so gentle slopes read from the air. */
export const Y_SCALE = 2.5 * UNIT;
/** Buildings are drawn slightly tall for the same reason. */
export const BUILDING_SCALE = 1.25 * UNIT;

export const worldX = (x: number) => x - HALF;
export const worldZ = (z: number) => z - HALF;

export function cellFromPoint(px: number, pz: number): number {
  const clamp = (v: number) => Math.min(GRID_SIZE - 1, Math.max(0, Math.round(v + HALF)));
  return clamp(pz) * GRID_SIZE + clamp(px);
}

/** Nodes and pipes win over whatever ground is in front of them. */
export const hasPriorityHit = (e: ThreeEvent<MouseEvent | PointerEvent>) =>
  e.intersections.some((i) => i.object.userData.pick);

const CORNERS = GRID_SIZE + 1;
const heightCache = new WeakMap<City, Float32Array>();

/** Smooth ground: world height at each of the (size+1)² cell corners. */
export function cornerHeights(city: City): Float32Array {
  const cached = heightCache.get(city);
  if (cached) return cached;
  const out = new Float32Array(CORNERS * CORNERS);
  for (let z = 0; z < CORNERS; z++) {
    for (let x = 0; x < CORNERS; x++) {
      let sum = 0;
      let n = 0;
      for (const [cx, cz] of [[x - 1, z - 1], [x, z - 1], [x - 1, z], [x, z]]) {
        if (cx < 0 || cz < 0 || cx >= GRID_SIZE || cz >= GRID_SIZE) continue;
        sum += city.cells[cz * GRID_SIZE + cx].terrainHeight;
        n++;
      }
      out[z * CORNERS + x] = (sum / n) * Y_SCALE;
    }
  }
  heightCache.set(city, out);
  return out;
}

/** World height of the ground at a point given in world units. */
export function groundAt(city: City, wx: number, wz: number): number {
  const h = cornerHeights(city);
  const u = Math.min(GRID_SIZE - 1e-3, Math.max(0, wx + SPAN / 2));
  const v = Math.min(GRID_SIZE - 1e-3, Math.max(0, wz + SPAN / 2));
  const x = Math.floor(u);
  const z = Math.floor(v);
  const fx = u - x;
  const fz = v - z;
  const at = (cx: number, cz: number) => h[cz * CORNERS + cx];
  return (
    (at(x, z) * (1 - fx) + at(x + 1, z) * fx) * (1 - fz) +
    (at(x, z + 1) * (1 - fx) + at(x + 1, z + 1) * fx) * fz
  );
}

export const groundY = (city: City, x: number, z: number) => groundAt(city, worldX(x), worldZ(z));

/** Uniforms shared by every storm-aware material. Written once per frame. */
export const stormUniforms = {
  uTime: { value: 0 },
  /** 0..1, how hard it is raining. */
  uRain: { value: 0 },
  /** 0..1 lightning brightness. */
  uFlash: { value: 0 },
  /** Mirror image of the buildings and sky. */
  uMirror: { value: null as THREE.Texture | null },
  uMirrorMatrix: { value: new THREE.Matrix4() },
};

export const loadColour = (load: number, blocked: number) =>
  load >= 0.95 || blocked >= 0.6 ? "#ff4d4f" : load >= 0.6 || blocked >= 0.25 ? "#ffc53d" : "#3ddc84";

/** Position along a polyline (metres) at distance `d` metres, with heading. */
export function pointAlong(points: [number, number][], d: number) {
  let left = d;
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1];
    const [x1, z1] = points[i];
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (left <= length || i === points.length - 1) {
      const t = length > 0 ? Math.min(1, left / length) : 0;
      return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, angle: Math.atan2(x1 - x0, z1 - z0) };
    }
    left -= length;
  }
  return { x: points[0][0], z: points[0][1], angle: 0 };
}

/** Flat ribbon following a polyline. Points in metres; `lift` gives the world height at each. */
export function ribbon(
  points: [number, number][],
  widthMetres: number,
  height: (wx: number, wz: number) => number,
  stepMetres = 8,
): THREE.BufferGeometry {
  const dense: [number, number][] = [];
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1];
    const [x1, z1] = points[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / stepMetres));
    for (let k = 0; k < n; k++) dense.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
  }
  dense.push(points[points.length - 1]);
  const line = dense.filter(
    (p, i) => i === 0 || Math.hypot(p[0] - dense[i - 1][0], p[1] - dense[i - 1][1]) > 0.05,
  );
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let run = 0;
  line.forEach(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)];
    const [bx, bz] = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / len) * (widthMetres / 2);
    const nz = ((bx - ax) / len) * (widthMetres / 2);
    if (i > 0) run += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
    const y = height(x * UNIT, z * UNIT);
    position.push((x + nx) * UNIT, y, (z + nz) * UNIT, (x - nx) * UNIT, y, (z - nz) * UNIT);
    uv.push(0, run, 1, run);
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Text on a dark pill, drawn as a sprite so it clips correctly in the split view. */
export function labelTexture(text: string, colour = "#ffffff", background = "rgba(10,16,28,0.86)") {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  const font = "600 44px system-ui, sans-serif";
  c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 56;
  canvas.height = 76;
  c.font = font;
  c.fillStyle = background;
  c.beginPath();
  c.roundRect(2, 2, canvas.width - 4, 72, 20);
  c.fill();
  c.fillStyle = colour;
  c.textBaseline = "middle";
  c.fillText(text, 28, 40);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: canvas.width / canvas.height };
}

let glow: THREE.Texture | null = null;
/** Soft round glow used for lamps, headlights and beacons. */
export function glowTexture(): THREE.Texture {
  if (glow) return glow;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,0.65)");
  g.addColorStop(0.5, "rgba(255,255,255,0.14)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  glow = new THREE.CanvasTexture(canvas);
  return glow;
}

let deck: THREE.Texture | null = null;
/** Wet asphalt with kerbs and a dashed centre line. `u` runs across, `v` along in metres. */
export function deckTexture(): THREE.Texture {
  if (deck) return deck;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#50555d";
  c.fillRect(0, 0, 64, 64);
  c.fillStyle = "#a9a598";
  c.fillRect(0, 0, 4, 64);
  c.fillRect(60, 0, 4, 64);
  c.fillStyle = "#e4dfcf";
  c.fillRect(30, 0, 3, 30);
  deck = new THREE.CanvasTexture(canvas);
  deck.wrapT = THREE.RepeatWrapping;
  deck.repeat.set(1, 1 / 12);
  deck.colorSpace = THREE.SRGBColorSpace;
  deck.anisotropy = 8;
  return deck;
}
