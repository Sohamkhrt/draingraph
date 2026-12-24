"use client";

import { useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import type { Group } from "three";
import type { Session } from "@/sim/session";
import type { Intervention, InterventionKind } from "@/sim/types";
import { Cars } from "./scene/Cars";
import { Buildings, Flyovers, Lamps, Rooftops, Trains, Trees } from "./scene/CityBlocks";
import { Ground } from "./scene/Ground";
import { Network } from "./scene/Network";
import { RenderRig } from "./scene/RenderRig";
import { Rescue } from "./scene/Rescue";
import { Beacons, Slots } from "./scene/Slots";
import { Storm } from "./scene/Storm";
import { Water } from "./scene/Water";
import { Works } from "./scene/Works";
import { CameraMove, Ready, SHOTS } from "./scene/CameraMove";
import type { ViewMode } from "./scene/shared";

export interface CitySceneProps {
  session: Session;
  view: ViewMode;
  /** Tool whose build sites are on show, or null. */
  building: InterventionKind | null;
  interventions: Intervention[];
  /** Show the ₹0 run beside the live one. */
  comparing: boolean;
  /** Turn slowly, for the briefing. */
  orbit: boolean;
  /** Pulse on choked and overflowing drains, while the storm is on. */
  alerts: boolean;
  /** Bump to glide back to the overview. */
  home: number;
  onReady: () => void;
  onSite: (target: string) => void;
  onHoverSite: (target: string | null) => void;
  onDispatch: (nodeId: string) => void;
}

export default function CityScene({
  session,
  view,
  building,
  interventions,
  comparing,
  orbit,
  alerts,
  home,
  onReady,
  onSite,
  onHoverSite,
  onDispatch,
}: CitySceneProps) {
  const { city } = session;
  const before = useRef<Group>(null);
  const after = useRef<Group>(null);
  /** Sharpness ceiling; drops a notch whenever the machine can't keep up. */
  const [sharpness, setSharpness] = useState(1.5);
  const dressed = view === "standard";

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
      {dressed && (
        <>
          <Rooftops city={city} />
          <Trains city={city} />
          <Trees city={city} />
          <Lamps city={city} />
        </>
      )}
      <group ref={after}>
        <Works city={city} works={interventions} />
        <Water session={session} view={view} layer="live" />
        <Cars session={session} layer="live" />
        <Rescue session={session} layer="live" />
        <Network session={session} layer="live" xray={view === "network"} />
        {alerts && <Beacons session={session} onDispatch={onDispatch} />}
      </group>
      {comparing && (
        <group ref={before} visible={false}>
          <Water session={session} view={view} layer="before" />
          <Cars session={session} layer="before" />
          <Rescue session={session} layer="before" />
          <Network session={session} layer="before" xray={view === "network"} />
        </group>
      )}
      <RenderRig city={city} mirror={dressed} beforeRef={before} afterRef={after} comparing={comparing} />
      {building && <Slots session={session} kind={building} onPick={onSite} onHover={onHoverSite} />}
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
