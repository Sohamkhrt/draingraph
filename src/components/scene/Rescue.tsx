"use client";

/** The human stake: an ambulance trying to get from Hindmata to KEM Hospital. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { HOSPITAL, PASSABLE_DEPTH, PATIENT, type Route } from "@/sim/access";
import type { Layer, Session } from "@/sim/session";
import { cellAt } from "@/sim/ward";
import { glowTexture, groundAt, labelTexture, pointAlong, ribbon, UNIT, Y_SCALE } from "./shared";
import { RAISED_LIFT } from "./Works";

/** Drawn speed of the ambulance, metres per second of real time. */
const PACE = 85;

export function Label({
  text,
  position,
  size = 0.026,
  colour,
  background,
}: {
  text: string;
  position: [number, number, number];
  /** Height as a share of the view, whatever the distance. */
  size?: number;
  colour?: string;
  background?: string;
}) {
  const { texture, aspect } = useMemo(() => labelTexture(text, colour, background), [text, colour, background]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite
      position={position}
      scale={[size * aspect, size, 1]}
      renderOrder={30}
      raycast={() => null}
      userData={{ noMirror: true }}
    >
      <spriteMaterial map={texture} depthTest={false} transparent fog={false} sizeAttenuation={false} />
    </sprite>
  );
}

/** How fast the ambulance dares to drive through water, 0..1. */
const caution = (depth: number) => Math.min(1, Math.max(0.12, 1.15 - depth / PASSABLE_DEPTH));

/** On a raised road, or within half a carriageway of one. */
const onRaised = (x: number, z: number, raised: Uint8Array) =>
  [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].some(([dx, dz]) => raised[cellAt(x + dx, z + dz)] === 1);

/** Metres along `route` before the water gets too deep, or its full length. */
function dryDistance(route: Route, depth: Float32Array, raised: Uint8Array): number {
  for (let d = 0; d < route.metres; d += 8) {
    const { x, z } = pointAlong(route.points, d);
    if (depth[cellAt(x, z)] > PASSABLE_DEPTH && !onRaised(x, z, raised)) return d;
  }
  return route.metres;
}

export function Rescue({
  session,
  layer,
  direct,
}: {
  session: Session;
  layer: Layer;
  /** Stay on the main road instead of showing detours. */
  direct: boolean;
}) {
  const { city, accessMap } = session;
  const van = useRef<THREE.Group>(null);
  const red = useRef<THREE.SpriteMaterial>(null);
  const blue = useRef<THREE.SpriteMaterial>(null);
  const line = useRef<THREE.Mesh>(null);
  const paint = useRef<THREE.MeshBasicMaterial>(null);
  const cross = useRef<THREE.Group>(null);
  const patient = useRef<THREE.Group>(null);
  const progress = useRef({ route: null as Route | null, raised: null as Uint8Array | null, d: 0, time: 0 });

  const at = (x: number, z: number, lift = 0): [number, number, number] => [
    x * UNIT,
    groundAt(city, x * UNIT, z * UNIT) + lift,
    z * UNIT,
  ];

  useFrame(({ clock }, delta) => {
    const { access, state, raised } = session.layer(layer);
    const open = access.route !== null;
    const route = (direct ? null : access.route) ?? accessMap.dry;
    const p = progress.current;
    // A replayed storm sends the ambulance off again.
    if (state.time < p.time) p.d = 0;
    p.time = state.time;
    if (p.route !== route || p.raised !== raised) {
      p.route = route;
      p.raised = raised;
      const old = line.current!.geometry;
      line.current!.geometry = ribbon(route.points, 7, (wx, wz) => {
        return groundAt(city, wx, wz) + 0.06 + (onRaised(wx / UNIT, wz / UNIT, raised) ? RAISED_LIFT : 0);
      });
      old.dispose();
      if (p.d > route.metres) p.d = 0;
    }
    const limit = dryDistance(route, state.waterDepth, raised);
    const clear = limit >= route.metres;
    const here = pointAlong(route.points, Math.min(p.d, route.metres));
    const ahead = pointAlong(route.points, Math.min(p.d + 10, route.metres));
    const deep = [here, ahead].some(({ x, z }) => {
      return state.waterDepth[cellAt(x, z)] > PASSABLE_DEPTH && !onRaised(x, z, raised);
    });
    if (!deep) p.d += Math.min(delta, 0.1) * PACE * (onRaised(here.x, here.z, raised) ? 1 : caution(state.waterDepth[cellAt(here.x, here.z)]));
    // Arrived: pause at the gate, then run the trip again.
    if (p.d > route.metres + PACE * 1.5) p.d = 0;
    const { x, z, angle } = pointAlong(route.points, Math.min(p.d, route.metres));
    const cell = cellAt(x, z);
    const [wx, wy, wz] = at(x, z);
    const float = Math.max(0, state.waterDepth[cell] - PASSABLE_DEPTH) * Y_SCALE;
    van.current!.position.set(wx, wy + 0.05 + (onRaised(x, z, raised) ? RAISED_LIFT : float), wz);
    van.current!.rotation.y = angle;

    const blink = Math.sin(clock.elapsedTime * 7) > 0;
    red.current!.opacity = blink ? 1 : 0.12;
    blue.current!.opacity = blink ? 0.12 : 1;
    paint.current!.color.set(clear ? "#38f0a0" : "#ff3b30");
    paint.current!.opacity = clear ? 0.8 : 0.5 + 0.3 * Math.sin(clock.elapsedTime * 4);

    cross.current!.visible = !open;
    patient.current!.visible = open;
    if (!open) {
      const stop = pointAlong(route.points, Math.min(limit + 14, route.metres));
      cross.current!.position.set(...at(stop.x, stop.z, 0.9 + state.waterDepth[cellAt(stop.x, stop.z)] * Y_SCALE));
    }
  });

  return (
    <group>
      <mesh ref={line} renderOrder={4} raycast={() => null} frustumCulled={false} userData={{ noMirror: true }}>
        <bufferGeometry />
        <meshBasicMaterial
          ref={paint}
          transparent
          depthTest={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          fog={false}
        />
      </mesh>
      <group ref={van} renderOrder={5}>
        <mesh position={[0, 0.16, 0]} raycast={() => null} renderOrder={6}>
          <boxGeometry args={[0.3, 0.27, 0.62]} />
          <meshBasicMaterial color="#f4f6f8" />
        </mesh>
        <mesh position={[0, 0.15, 0]} raycast={() => null} renderOrder={6}>
          <boxGeometry args={[0.306, 0.06, 0.63]} />
          <meshBasicMaterial color="#d8232a" />
        </mesh>
        <sprite position={[-0.12, 0.38, 0.1]} scale={1.5} renderOrder={7} raycast={() => null}>
          <spriteMaterial ref={red} map={glowTexture()} color="#ff2a2a" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <sprite position={[0.12, 0.38, 0.1]} scale={1.5} renderOrder={7} raycast={() => null}>
          <spriteMaterial ref={blue} map={glowTexture()} color="#3b7dff" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>
      <group ref={cross} visible={false}>
        <Label text="✕ Road under water" position={[0, 0.5, 0]} background="rgba(200,24,24,0.95)" />
      </group>
      <group ref={patient}>
        <Label text="Patient" position={at(PATIENT.x, PATIENT.z - 30, 2)} background="rgba(180,83,9,0.95)" />
      </group>
      <Label text="✚ KEM Hospital" position={at(HOSPITAL.x + 20, HOSPITAL.z + 30, 3)} background="rgba(5,122,85,0.95)" />
    </group>
  );
}
