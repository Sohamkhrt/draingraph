"use client";

/** The street-level city: one ground mesh with roads, rails, parks and lamplight painted on. */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { GRID_SIZE, WARD_METRES } from "@/sim/ward";
import type { City, Surface } from "@/sim/types";
import { MAJOR, scene } from "./sceneData";
import {
  cellFromPoint,
  cornerHeights,
  hasPriorityHit,
  SPAN,
  stormUniforms,
  type PickHandlers,
  type ViewMode,
} from "./shared";

const SIZE = 2048;
const PX = SIZE / WARD_METRES;
type Ctx = CanvasRenderingContext2D;

const ZONES: Record<Surface, string> = {
  road: "#3f55b8",
  commercial: "#8b4fc4",
  residential: "#6f86dd",
  park: "#2fae55",
  open: "#63bd63",
  rail: "#8a8f9b",
};

function canvas(size: number): [HTMLCanvasElement, Ctx] {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  const c = el.getContext("2d")!;
  c.scale(size / WARD_METRES, size / WARD_METRES);
  c.translate(WARD_METRES / 2, WARD_METRES / 2);
  c.lineJoin = "round";
  c.lineCap = "round";
  return [el, c];
}

function trace(c: Ctx, points: number[][]) {
  c.beginPath();
  points.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
}

function traceBuilding(c: Ctx, b: number[]) {
  c.beginPath();
  for (let i = 1; i < b.length; i += 2) {
    if (i === 1) c.moveTo(b[i], b[i + 1]);
    else c.lineTo(b[i], b[i + 1]);
  }
  c.closePath();
}

const stroke = (c: Ctx, points: number[][], width: number, colour: string) => {
  trace(c, points);
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.stroke();
};

/** Lamp posts every 38 m on the main roads, alternating sides. */
export function lampPositions(): [number, number][] {
  const out: [number, number][] = [];
  for (const road of scene.roads) {
    if (!MAJOR.has(road.c)) continue;
    let carry = 19;
    for (let i = 1; i < road.p.length; i++) {
      const [x0, z0] = road.p[i - 1];
      const [x1, z1] = road.p[i];
      const length = Math.hypot(x1 - x0, z1 - z0);
      for (; carry < length; carry += 38) {
        const t = carry / length;
        const side = out.length % 2 ? 1 : -1;
        const x = x0 + (x1 - x0) * t - ((z1 - z0) / length) * (road.w / 2 + 1) * side;
        const z = z0 + (z1 - z0) * t + ((x1 - x0) / length) * (road.w / 2 + 1) * side;
        if (Math.abs(x) < 795 && Math.abs(z) < 795) out.push([x, z]);
      }
      carry -= length;
    }
  }
  // Dual carriageways would otherwise be lit twice.
  return out.filter((a, i) => !out.slice(0, i).some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 14));
}

function paintAlbedo(city: City): HTMLCanvasElement {
  const [el, c] = canvas(SIZE);
  c.fillStyle = "#4a4843";
  c.fillRect(-800, -800, 1600, 1600);
  const tint: Partial<Record<Surface, string>> = {
    open: "rgba(84,86,66,0.55)",
    rail: "rgba(70,60,54,0.9)",
    park: "rgba(52,74,44,0.8)",
  };
  for (const cell of city.cells) {
    const colour = tint[cell.surface];
    if (!colour) continue;
    c.fillStyle = colour;
    c.fillRect(cell.x * 20 - 801, cell.z * 20 - 801, 22, 22);
  }
  // Grime, so nothing looks like flat vector art.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5000; i++) {
    c.fillStyle = rand() < 0.5 ? "rgba(20,20,20,0.07)" : "rgba(150,140,120,0.05)";
    c.beginPath();
    c.arc(rand() * 1600 - 800, rand() * 1600 - 800, 2 + rand() * 16, 0, 7);
    c.fill();
  }
  for (const g of scene.greens) {
    trace(c, g);
    c.closePath();
    c.fillStyle = "#33502c";
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = "#5b5d52";
    c.stroke();
  }
  for (const rail of scene.rails) {
    stroke(c, rail, 4.2, "#3a332e");
    stroke(c, rail, 2, "#7d7f84");
    stroke(c, rail, 1.1, "#3a332e");
  }
  // Contact shadows ground the buildings.
  c.save();
  c.shadowColor = "rgba(0,0,0,0.85)";
  c.shadowBlur = 9 * PX;
  c.fillStyle = "#1b1b1c";
  for (const b of scene.buildings) {
    traceBuilding(c, b);
    c.fill();
  }
  c.restore();
  const roads = [...scene.roads].sort((a, b) => a.w - b.w);
  for (const r of roads) stroke(c, r.p, r.w + 4.5, "#5d5a54");
  for (const r of roads) stroke(c, r.p, r.w, MAJOR.has(r.c) ? "#26282c" : "#303135");
  c.lineCap = "butt";
  for (const r of roads) {
    if (!MAJOR.has(r.c)) continue;
    c.setLineDash([4, 6]);
    stroke(c, r.p, 0.45, "rgba(235,235,225,0.75)");
    c.setLineDash([]);
  }
  return el;
}

/** Red: carriageway, which is wet and shiny. Green: lamplight on the ground. */
function paintMask(lamps: [number, number][]): HTMLCanvasElement {
  const [el, c] = canvas(1024);
  c.fillStyle = "#000";
  c.fillRect(-800, -800, 1600, 1600);
  for (const r of scene.roads) stroke(c, r.p, r.w + 1, r.c === "service" ? "#900000" : "#ff0000");
  c.globalCompositeOperation = "lighter";
  for (const [x, z] of lamps) {
    const g = c.createRadialGradient(x, z, 0, x, z, 24);
    g.addColorStop(0, "rgb(0,190,0)");
    g.addColorStop(0.35, "rgb(0,80,0)");
    g.addColorStop(1, "rgb(0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - 24, z - 24, 48, 48);
  }
  return el;
}

function paintZones(city: City): HTMLCanvasElement {
  const [el, c] = canvas(1024);
  for (const cell of city.cells) {
    c.fillStyle = ZONES[cell.surface];
    c.fillRect(cell.x * 20 - 800, cell.z * 20 - 800, 20.5, 20.5);
  }
  return el;
}

function texture(el: HTMLCanvasElement, colour: boolean) {
  const t = new THREE.CanvasTexture(el);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function Ground({ city, view, onPick, onHover }: { city: City; view: ViewMode } & PickHandlers) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(SPAN, SPAN, GRID_SIZE, GRID_SIZE);
    g.rotateX(-Math.PI / 2);
    const heights = cornerHeights(city);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heights[i]);
    g.computeVertexNormals();
    return g;
  }, [city]);

  const maps = useMemo(
    () => ({
      albedo: texture(paintAlbedo(city), true),
      zones: texture(paintZones(city), true),
      mask: texture(paintMask(lampPositions()), false),
    }),
    [city],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      Object.values(maps).forEach((t) => t.dispose());
    },
    [geometry, maps],
  );

  const material = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ map: maps.albedo });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, stormUniforms, { uMask: { value: maps.mask } });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform mat4 uMirrorMatrix;\nvarying vec4 vMirror;\nvarying vec3 vWorld;")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvec4 w = modelMatrix * vec4(position, 1.0);\nvWorld = w.xyz;\nvMirror = uMirrorMatrix * w;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D uMask, uMirror;
          uniform float uTime, uRain, uFlash;
          varying vec4 vMirror;
          varying vec3 vWorld;`,
        )
        .replace(
          "#include <opaque_fragment>",
          `vec3 mask = texture2D(uMask, vMapUv).rgb;
          float wet = mask.r * (0.35 + 0.65 * smoothstep(0.0, 0.25, uRain));
          vec3 toEye = normalize(cameraPosition - vWorld);
          float graze = pow(1.0 - toEye.y, 2.0);
          // Uneven tarmac: puddles mirror, ruts scatter.
          float rough = sin(vWorld.x * 9.0) * sin(vWorld.z * 7.3 + vWorld.x * 3.1);
          vec2 wobble = vec2(rough * 0.004, sin(vWorld.z * 31.0 + uTime * 9.0) * 0.006 * uRain);
          vec2 at = vMirror.xy / vMirror.w + wobble;
          vec3 mirror = (texture2D(uMirror, at).rgb + texture2D(uMirror, at + vec2(0.0, 0.012)).rgb
            + texture2D(uMirror, at + vec2(0.0, 0.028)).rgb) / 3.0;
          outgoingLight = mix(outgoingLight, mirror, wet * (0.16 + 0.5 * graze) * (0.75 + 0.25 * rough));
          outgoingLight += vec3(1.0, 0.62, 0.26) * mask.g * (0.16 + 0.5 * mask.r);
          #include <opaque_fragment>`,
        );
    };
    return m;
  }, [maps]);
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    material.map = view === "zoning" ? maps.zones : maps.albedo;
    material.color.set(view === "network" ? "#5a6472" : "#ffffff");
  }, [material, maps, view]);

  return (
    <group userData={{ noMirror: true }}>
      <mesh
        geometry={geometry}
        material={material}
        onClick={(e) => {
          if (e.delta > 5 || hasPriorityHit(e)) return;
          e.stopPropagation();
          onPick({ type: "cell", index: cellFromPoint(e.point.x, e.point.z) });
        }}
        onPointerMove={(e) => {
          if (hasPriorityHit(e)) return;
          e.stopPropagation();
          onHover({ type: "cell", index: cellFromPoint(e.point.x, e.point.z) });
        }}
        onPointerOut={() => onHover(null)}
      />
      <Skirt city={city} />
    </group>
  );
}

/** Closes the sides of the block so the ward reads as a cut-out model. */
function Skirt({ city }: { city: City }) {
  const geometry = useMemo(() => {
    const h = cornerHeights(city);
    const n = GRID_SIZE + 1;
    const position: number[] = [];
    const wall = (ax: number, az: number, bx: number, bz: number) => {
      const y = (x: number, z: number) => h[z * n + x];
      const p = (x: number, z: number, top: boolean) => [
        x - SPAN / 2,
        top ? y(x, z) : -1.4,
        z - SPAN / 2,
      ];
      position.push(
        ...p(ax, az, true), ...p(ax, az, false), ...p(bx, bz, true),
        ...p(bx, bz, true), ...p(ax, az, false), ...p(bx, bz, false),
      );
    };
    for (let i = 0; i < GRID_SIZE; i++) {
      wall(i, GRID_SIZE, i + 1, GRID_SIZE);
      wall(i + 1, 0, i, 0);
      wall(0, i, 0, i + 1);
      wall(GRID_SIZE, i + 1, GRID_SIZE, i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.computeVertexNormals();
    return g;
  }, [city]);
  return (
    <mesh geometry={geometry}>
      <meshLambertMaterial color="#2b2622" />
    </mesh>
  );
}
