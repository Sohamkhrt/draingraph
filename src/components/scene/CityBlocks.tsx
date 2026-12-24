"use client";

/** Real buildings with lit windows, flyovers, stalled trains, trees and street lamps. */
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { seededRandom } from "@/sim/ward";
import type { City } from "@/sim/types";
import { lampPositions } from "./Ground";
import { scene } from "./sceneData";
import {
  BUILDING_SCALE,
  deckTexture,
  glowTexture,
  groundAt,
  pointAlong,
  ribbon,
  stormUniforms,
  UNIT,
  type ViewMode,
} from "./shared";

const WALLS = ["#8f8a7e", "#a39a88", "#7c8288", "#9c8672", "#87918c", "#b0a792", "#74706b", "#94796a"];
const ROOFS = ["#75736f", "#827d77", "#6a6e72", "#8a7f72"];
/** Small sheds: rusted tin and the blue tarpaulin of every Mumbai monsoon. */
const SHEDS = ["#2f5f8f", "#2a567f", "#6b4a37", "#5c5750", "#70685c"];

function buildingGeometry(city: City): THREE.BufferGeometry {
  const rand = seededRandom(1905);
  const position: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  /** Metres along the wall, metres up, per-building seed, wall height (0 on roofs). */
  const facade: number[] = [];
  const tint = new THREE.Color();
  for (const b of scene.buildings) {
    const metres = b[0];
    const ring: THREE.Vector2[] = [];
    for (let i = 1; i < b.length; i += 2) ring.push(new THREE.Vector2(b[i], b[i + 1]));
    if (THREE.ShapeUtils.isClockWise(ring)) ring.reverse();
    let base = Infinity;
    for (const p of ring) base = Math.min(base, groundAt(city, p.x * UNIT, p.y * UNIT));
    const top = base + metres * BUILDING_SCALE;
    const seed = rand();
    const shed = metres < 5;
    tint.set(WALLS[Math.floor(rand() * WALLS.length)]).multiplyScalar(0.75 + rand() * 0.35);
    const wall = tint.toArray();
    let along = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const length = p.distanceTo(q);
      const nx = (q.y - p.y) / (length || 1);
      const nz = -(q.x - p.x) / (length || 1);
      const a = [p.x * UNIT, p.y * UNIT, along];
      const c = [q.x * UNIT, q.y * UNIT, along + length];
      for (const [[x, z, u], up] of [[a, 0], [a, 1], [c, 0], [c, 0], [a, 1], [c, 1]] as [number[], number][]) {
        position.push(x, up ? top : base - 0.05, z);
        normal.push(nx, 0, nz);
        colour.push(...wall);
        facade.push(u, up * metres, seed, shed ? 0.01 : metres);
      }
      along += length;
    });
    // Blue tarpaulin belongs on huts, not on mill sheds.
    const hut = Math.abs(THREE.ShapeUtils.area(ring)) < 260;
    const roofs = shed ? (hut ? SHEDS : SHEDS.slice(2)) : ROOFS;
    tint.set(roofs[Math.floor(rand() * roofs.length)]).multiplyScalar(0.8 + rand() * 0.4);
    const roof = tint.toArray();
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, [])) {
      for (const v of [i, k, j]) {
        position.push(ring[v].x * UNIT, top, ring[v].y * UNIT);
        normal.push(0, 1, 0);
        colour.push(...roof);
        facade.push(0, 0, seed, 0);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.setAttribute("aFacade", new THREE.Float32BufferAttribute(facade, 4));
  return g;
}

function buildingMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const lit = { value: 1 };
  m.userData.lit = lit;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stormUniforms, { uLit: lit });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aFacade;\nvarying vec4 vFacade;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFacade = aFacade;");
    shader.fragmentShader = shader.fragmentShader
      // Normals are stored facing outward, whatever the triangle winding.
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;")
      .replace(
        "#include <common>",
        `#include <common>
        varying vec4 vFacade;
        uniform float uLit;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 windowGlow = vec3(0.0);
        if (vFacade.w > 0.0) {
          // Interpolation wobbles the seed enough to make windows sparkle, so snap it.
          float seed = floor(vFacade.z * 1024.0 + 0.5) / 1024.0;
          // Rain streaks and grime, darker toward the street.
          float streak = hash(vec2(floor(vFacade.x * 1.3), seed * 91.0));
          diffuseColor.rgb *= 0.72 + 0.2 * smoothstep(0.0, 14.0, vFacade.y) + 0.12 * streak;
          if (vFacade.w > 1.0) {
            vec2 grid = vec2(vFacade.x / 3.1, vFacade.y / 3.2);
            vec2 id = floor(grid);
            vec2 f = fract(grid);
            vec2 px = fwidth(grid);
            // Windows melt into an average glow once they are smaller than a pixel.
            float far = smoothstep(0.22, 0.6, max(px.x, px.y));
            float pane = smoothstep(0.2 - px.x, 0.2 + px.x, f.x) * smoothstep(0.8 + px.x, 0.8 - px.x, f.x)
              * smoothstep(0.3 - px.y, 0.3 + px.y, f.y) * smoothstep(0.8 + px.y, 0.8 - px.y, f.y);
            float r = hash(id + seed * 517.0);
            float share = 0.2 + 0.3 * fract(seed * 7.0);
            float on = step(r, share);
            vec3 warm = mix(vec3(1.0, 0.62, 0.26), vec3(0.8, 0.92, 1.0), step(0.72, fract(r * 57.0)));
            float shop = step(vFacade.y, 3.2) * step(0.45, fract(seed * 13.0));
            float light = mix(pane * max(on, shop), 0.3 * share, far);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.09, 0.12), pane * (1.0 - far) * 0.8);
            windowGlow = warm * light * uLit * (0.55 + 0.6 * fract(r * 31.0) + 0.5 * shop);
          }
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        "outgoingLight += windowGlow;\n#include <opaque_fragment>",
      );
  };
  return m;
}

export function Buildings({ city, view }: { city: City; view: ViewMode }) {
  const geometry = useMemo(() => buildingGeometry(city), [city]);
  const material = useMemo(() => buildingMaterial(), []);
  useLayoutEffect(() => {
    const ghost = view !== "standard";
    material.transparent = ghost;
    material.opacity = view === "network" ? 0.16 : ghost ? 0.4 : 1;
    material.depthWrite = !ghost;
    material.userData.lit.value = ghost ? 0.15 : 1;
    material.needsUpdate = true;
  }, [material, view]);
  // Clicks go to the ground, so tall blocks never swallow them.
  return <mesh geometry={geometry} material={material} raycast={() => null} castShadow receiveShadow />;
}

/** Black plastic water tanks and stairheads: no Mumbai roof is without them. */
export function Rooftops({ city }: { city: City }) {
  const { tanks, heads } = useMemo(() => {
    const rand = seededRandom(77);
    const tanks: [number, number, number][] = [];
    const heads: [number, number, number][] = [];
    for (const b of scene.buildings) {
      if (b[0] < 8) continue;
      const ring: [number, number][] = [];
      let base = Infinity;
      for (let i = 1; i < b.length; i += 2) {
        ring.push([b[i], b[i + 1]]);
        base = Math.min(base, groundAt(city, b[i] * UNIT, b[i + 1] * UNIT));
      }
      const top = base + b[0] * BUILDING_SCALE;
      const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      if (!insidePolygon(cx, cz, ring)) continue;
      heads.push([cx * UNIT, top, cz * UNIT]);
      for (let k = 0; k < 3; k++) {
        const [px, pz] = ring[Math.floor(rand() * ring.length)];
        const x = cx + (px - cx) * 0.6;
        const z = cz + (pz - cz) * 0.6;
        if (Math.hypot(x - cx, z - cz) > 4 && insidePolygon(x, z, ring)) tanks.push([x * UNIT, top, z * UNIT]);
      }
    }
    return { tanks, heads };
  }, [city]);
  const tank = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    tanks.forEach(([x, y, z], i) => tank.current!.setMatrixAt(i, m.setPosition(x, y + 0.07, z)));
    heads.forEach(([x, y, z], i) => head.current!.setMatrixAt(i, m.setPosition(x, y + 0.09, z)));
    tank.current!.instanceMatrix.needsUpdate = true;
    head.current!.instanceMatrix.needsUpdate = true;
  }, [tanks, heads]);
  return (
    <group userData={{ noMirror: true }}>
      <instancedMesh ref={tank} args={[undefined, undefined, tanks.length]} frustumCulled={false} raycast={() => null}>
        <cylinderGeometry args={[0.06, 0.065, 0.14, 7]} />
        <meshLambertMaterial color="#17191c" />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, heads.length]} frustumCulled={false} raycast={() => null}>
        <boxGeometry args={[0.2, 0.18, 0.26]} />
        <meshLambertMaterial color="#8d887e" />
      </instancedMesh>
    </group>
  );
}

/** Height above the street of an elevated deck, ramping down at its open ends. */
function deckLift(): (x: number, z: number) => number {
  const ends = scene.decks.flatMap((d) => [d.p[0], d.p[d.p.length - 1]]);
  const open = ends.filter(
    (e, i) =>
      Math.abs(e[0]) < 795 &&
      Math.abs(e[1]) < 795 &&
      !ends.some((o, j) => j !== i && Math.hypot(o[0] - e[0], o[1] - e[1]) < 3),
  );
  return (x, z) => {
    let nearest = Infinity;
    for (const [ex, ez] of open) nearest = Math.min(nearest, Math.hypot(ex - x, ez - z));
    const t = Math.min(1, nearest / 95);
    return 6.5 * t * t * (3 - 2 * t);
  };
}

export function Flyovers({ city }: { city: City }) {
  const { decks, piers } = useMemo(() => {
    const lift = deckLift();
    const height = (wx: number, wz: number) =>
      groundAt(city, wx, wz) + 0.03 + lift(wx / UNIT, wz / UNIT) * BUILDING_SCALE;
    const decks = scene.decks.map((d) => ribbon(d.p, d.w, height));
    const piers: [number, number, number, number][] = [];
    for (const d of scene.decks) {
      const length = d.p.reduce(
        (s, p, i) => (i ? s + Math.hypot(p[0] - d.p[i - 1][0], p[1] - d.p[i - 1][1]) : 0),
        0,
      );
      for (let at = 15; at < length; at += 30) {
        const { x, z } = pointAlong(d.p, at);
        const up = lift(x, z) * BUILDING_SCALE;
        if (up > 0.15) piers.push([x * UNIT, groundAt(city, x * UNIT, z * UNIT), z * UNIT, up]);
      }
    }
    return { decks, piers };
  }, [city]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    piers.forEach(([x, y, z, up], i) => {
      m.makeScale(1, up, 1).setPosition(x, y + up / 2, z);
      ref.current!.setMatrixAt(i, m);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [piers]);
  return (
    <group>
      {decks.map((g, i) => (
        <group key={i}>
          <mesh geometry={g} raycast={() => null}>
            <meshLambertMaterial map={deckTexture()} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={g} position={[0, -0.05, 0]} scale={[1, 1, 1]} raycast={() => null}>
            <meshLambertMaterial color="#77736b" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={ref} args={[undefined, undefined, piers.length]} frustumCulled={false} raycast={() => null}>
        <cylinderGeometry args={[0.07, 0.07, 1, 6]} />
        <meshLambertMaterial color="#77736b" />
      </instancedMesh>
    </group>
  );
}

/** Suburban locals stopped on the line, as they were for hours on 26 July 2005. */
export function Trains({ city }: { city: City }) {
  const cars = useMemo(() => {
    const out: { x: number; y: number; z: number; angle: number }[] = [];
    const lengthOf = (p: [number, number][]) =>
      p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
    const lines = scene.rails.filter((r) => lengthOf(r) > 420);
    [0, 3, 6, 9].forEach((k, t) => {
      const line = lines[k % lines.length];
      if (!line) return;
      const start = Math.min(120 + t * 170, lengthOf(line) - 260);
      for (let c = 0; c < 12; c++) {
        const { x, z, angle } = pointAlong(line, start + c * 21);
        out.push({ x: x * UNIT, z: z * UNIT, y: groundAt(city, x * UNIT, z * UNIT), angle });
      }
    });
    return out;
  }, [city]);
  const body = useRef<THREE.InstancedMesh>(null);
  const band = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    cars.forEach((c, i) => {
      o.position.set(c.x, c.y + 0.14, c.z);
      o.rotation.y = c.angle;
      o.updateMatrix();
      body.current!.setMatrixAt(i, o.matrix);
      o.position.y += 0.03;
      o.updateMatrix();
      band.current!.setMatrixAt(i, o.matrix);
    });
    body.current!.instanceMatrix.needsUpdate = true;
    band.current!.instanceMatrix.needsUpdate = true;
  }, [cars]);
  return (
    <group>
      <instancedMesh ref={body} args={[undefined, undefined, cars.length]} frustumCulled={false} raycast={() => null}>
        <boxGeometry args={[0.18, 0.22, 1]} />
        <meshLambertMaterial color="#6f3f7a" />
      </instancedMesh>
      <instancedMesh ref={band} args={[undefined, undefined, cars.length]} frustumCulled={false} raycast={() => null}>
        <boxGeometry args={[0.186, 0.055, 0.92]} />
        <meshBasicMaterial color="#ffd89a" />
      </instancedMesh>
    </group>
  );
}

function insidePolygon(x: number, z: number, p: [number, number][]) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
      inside = !inside;
  }
  return inside;
}

export function Trees({ city }: { city: City }) {
  const trees = useMemo(() => {
    const rand = seededRandom(33);
    const out: [number, number, number][] = [];
    for (const green of scene.greens) {
      const xs = green.map((p) => p[0]);
      const zs = green.map((p) => p[1]);
      const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      // Mostly around the edge: the middle of a maidan is a cricket pitch.
      const count = Math.min(60, (2 * (x1 - x0 + z1 - z0)) / 14);
      for (let i = 0; i < count; i++) {
        const x = x0 + rand() * (x1 - x0);
        const z = z0 + rand() * (z1 - z0);
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        const inner: [number, number] = [cx + (x - cx) * 1.25, cz + (z - cz) * 1.25];
        if (insidePolygon(x, z, green) && !insidePolygon(...inner, green)) out.push([x, z, 0.8 + rand() * 0.7]);
      }
    }
    for (const cell of city.cells) {
      if ((cell.surface === "open" || cell.surface === "residential") && rand() < 0.16) {
        out.push([cell.x * 20 - 790 + (rand() - 0.5) * 16, cell.z * 20 - 790 + (rand() - 0.5) * 16, 0.6 + rand() * 0.6]);
      }
    }
    return out;
  }, [city]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const colour = new THREE.Color();
    trees.forEach(([x, z, s], i) => {
      o.position.set(x * UNIT, groundAt(city, x * UNIT, z * UNIT) + 0.3 * s, z * UNIT);
      o.scale.set(0.28 * s, 0.34 * s, 0.28 * s);
      o.rotation.y = i;
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
      ref.current!.setColorAt(i, colour.set(i % 3 ? "#2f4a2b" : "#3d5731"));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [city, trees]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, trees.length]} frustumCulled={false} raycast={() => null} castShadow>
      <icosahedronGeometry args={[1, 1]} />
      <meshLambertMaterial flatShading />
    </instancedMesh>
  );
}

export function Lamps({ city }: { city: City }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        lampPositions().flatMap(([x, z]) => [x * UNIT, groundAt(city, x * UNIT, z * UNIT) + 0.42, z * UNIT]),
        3,
      ),
    );
    return g;
  }, [city]);
  return (
    <points geometry={geometry} raycast={() => null}>
      <pointsMaterial
        map={glowTexture()}
        color="#ffb35c"
        size={0.85}
        transparent
        opacity={0.85}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
