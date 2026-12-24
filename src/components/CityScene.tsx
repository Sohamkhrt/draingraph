"use client";

import { useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import type { Group } from "three";
import type { Layer, Session } from "@/sim/session";
import type { Intervention, InterventionKind } from "@/sim/types";
import { Cars } from "./scene/Cars";
import { Buildings, Flyovers, Lamps, Rooftops, Trains, Trees } from "./scene/CityBlocks";
import { FullPipes } from "./scene/FullPipes";
import { Ground } from "./scene/Ground";
import { Network } from "./scene/Network";
import { RenderRig } from "./scene/RenderRig";
import { Beacons, Slots } from "./scene/Slots";
import { Storm } from "./scene/Storm";
import { Water } from "./scene/Water";
import { Works } from "./scene/Works";
import { CameraMove, Ready, SHOTS } from "./scene/CameraMove";

export interface CitySceneProps {
  session: Session;
  /** "before" shows the same storm with nothing built. */
  layer: Layer;
  /** Tool whose build sites are on show, or null. */
  tool: InterventionKind | null;
  works: Intervention[];
  /** Turn slowly, on the start screen. */
  orbit: boolean;
  /** Pulse on clogged and overflowing drains, while the storm is on. */
  alerts: boolean;
  /** Bump to glide back to the overview. */
  home: number;
  onReady: () => void;
  onSite: (target: string) => void;
  onClear: (nodeId: string) => void;
}

export default function CityScene({
  session,
  layer,
  tool,
  works,
  orbit,
  alerts,
  home,
  onReady,
  onSite,
  onClear,
}: CitySceneProps) {
  const { city } = session;
  const before = useRef<Group>(null);
  const after = useRef<Group>(null);
  /** Sharpness ceiling; drops a notch whenever the machine can't keep up. */
  const [sharpness, setSharpness] = useState(1.5);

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
      <Storm session={session} view="standard" />
      <Ground city={city} view="standard" />
      <Buildings city={city} view="standard" />
      <Flyovers city={city} />
      <Rooftops city={city} />
      <Trains city={city} />
      <Trees city={city} />
      <Lamps city={city} />
      <group ref={after}>
        <Works city={city} works={layer === "live" ? works : []} />
        <Water key={`water-${layer}`} session={session} view="standard" layer={layer} />
        <Cars key={`cars-${layer}`} session={session} layer={layer} />
        <Network key={`pipes-${layer}`} session={session} layer={layer} xray={false} />
        <FullPipes session={session} layer={layer} />
        {alerts && <Beacons session={session} onDispatch={onClear} />}
      </group>
      <RenderRig city={city} mirror beforeRef={before} afterRef={after} comparing={false} />
      {tool && <Slots session={session} kind={tool} onPick={onSite} />}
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
      <Ready onReady={onReady} />
    </Canvas>
  );
}
