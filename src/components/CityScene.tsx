"use client";

import { useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import type { Group } from "three";
import type { Layer, Session } from "@/sim/session";
import { Cars } from "./scene/Cars";
import { Changes } from "./scene/Changes";
import { Buildings, Flyovers, Lamps, Rooftops, Trains, Trees } from "./scene/CityBlocks";
import { FullPipes } from "./scene/FullPipes";
import { Ground } from "./scene/Ground";
import { Network } from "./scene/Network";
import { RenderRig } from "./scene/RenderRig";
import { Storm } from "./scene/Storm";
import { Water } from "./scene/Water";
import { CameraMove, SHOTS } from "./scene/CameraMove";

export interface CitySceneProps {
  session: Session;
  layer: Layer;
  /** Bumped when the storm restarts, so the scene reads the new run. */
  run: number;
  /** Show the pipes through the ground. */
  xray: boolean;
  orbit: boolean;
  /** Bump to glide back to the overview. */
  home: number;
}

export default function CityScene({ session, layer, run, xray, orbit, home }: CitySceneProps) {
  const { city } = session;
  const before = useRef<Group>(null);
  const after = useRef<Group>(null);
  /** Sharpness ceiling; drops a notch whenever the machine can't keep up. */
  const [sharpness, setSharpness] = useState(1.5);
  const view = xray ? "network" : "standard";

  return (
    <Canvas
      shadows="percentage"
      dpr={[Math.min(1, sharpness), sharpness]}
      gl={{ powerPreference: "high-performance" }}
      // Upright phones need a wider lens to see the whole road.
      camera={{
        position: SHOTS.overview.eye,
        fov: window.innerHeight > window.innerWidth ? 60 : 40,
        near: 0.3,
        far: 320,
      }}
      onCreated={({ gl }) => {
        gl.shadowMap.autoUpdate = false;
      }}
    >
      <PerformanceMonitor onDecline={() => setSharpness((s) => Math.max(0.7, s - 0.25))} />
      <Storm session={session} view={view} />
      <Ground city={city} view={view} />
      <Buildings city={city} view={view} />
      <Flyovers city={city} />
      {!xray && (
        <>
          <Rooftops city={city} />
          <Trains city={city} />
          <Trees city={city} />
          <Lamps city={city} />
        </>
      )}
      <group ref={after} key={`${layer}-${run}`}>
        <Changes city={city} works={session.layer(layer).works} />
        <Water session={session} view="standard" layer={layer} />
        <Cars session={session} layer={layer} />
        <Network session={session} layer={layer} xray={xray} />
        <FullPipes session={session} layer={layer} />
      </group>
      <RenderRig city={city} mirror={!xray} beforeRef={before} afterRef={after} comparing={false} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        autoRotate={orbit}
        autoRotateSpeed={0.35}
        minDistance={8}
        maxDistance={110}
        maxPolarAngle={Math.PI * 0.45}
        target={SHOTS.overview.look}
      />
      <CameraMove shot="overview" trigger={home} />
    </Canvas>
  );
}
