"use client";

import { useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import type { Group } from "three";
import { patchCells } from "@/sim/interventions";
import type { Session } from "@/sim/session";
import type { Intervention } from "@/sim/types";
import { Cars } from "./scene/Cars";
import { Buildings, Flyovers, Lamps, Rooftops, Trains, Trees } from "./scene/CityBlocks";
import { Ground } from "./scene/Ground";
import { Network } from "./scene/Network";
import { RenderRig } from "./scene/RenderRig";
import { Rescue } from "./scene/Rescue";
import { Storm } from "./scene/Storm";
import { Water } from "./scene/Water";
import { HoverTiles, Works } from "./scene/Works";
import { CameraMove, Ready, SHOTS, type Shot } from "./scene/CameraMove";
import type { Pick, ViewMode } from "./scene/shared";

export interface CitySceneProps {
  session: Session;
  view: ViewMode;
  /** What a click currently targets. */
  target: "tile" | "node" | "edge" | "none";
  showMarkers: boolean;
  /** Silt and rank labels on the markers. */
  showTags: boolean;
  selectedNode: string | null;
  ranks: Record<string, number>;
  interventions: Intervention[];
  /** Show the do-nothing run beside the live one. */
  comparing: boolean;
  /** Where the guided demo wants the camera, or null to leave it alone. */
  shot: Shot | null;
  /** Keep the ambulance on the main road (opening story). */
  direct: boolean;
  onReady: () => void;
  onPick: (pick: Pick) => void;
  onHover: (pick: Pick | null) => void;
}

const NO_RANKS: Record<string, number> = {};

export default function CityScene({
  session,
  view,
  target,
  showMarkers,
  showTags,
  selectedNode,
  ranks,
  interventions,
  comparing,
  shot,
  direct,
  onReady,
  onPick,
  onHover,
}: CitySceneProps) {
  const { city } = session;
  const before = useRef<Group>(null);
  const after = useRef<Group>(null);
  const [hoverCell, setHoverCell] = useState<number | null>(null);
  const footprint = useMemo(
    () => (target === "tile" && hoverCell !== null ? patchCells(city, hoverCell) : []),
    [city, target, hoverCell],
  );

  const hover = (pick: Pick | null) => {
    setHoverCell(pick?.type === "cell" ? pick.index : null);
    onHover(pick);
  };

  /** Sharpness ceiling; drops a notch whenever the machine can't keep up. */
  const [sharpness, setSharpness] = useState(1.5);
  const dressed = view === "standard";

  return (
    <Canvas
      dpr={[Math.min(1, sharpness), sharpness]}
      gl={{ powerPreference: "high-performance" }}
      camera={{ position: SHOTS.street.eye, fov: 40, near: 0.3, far: 320 }}
      style={{ cursor: target === "none" ? "grab" : "crosshair" }}
    >
      <PerformanceMonitor onDecline={() => setSharpness((s) => Math.max(0.7, s - 0.25))} />
      <Storm session={session} view={view} />
      <Ground city={city} view={view} onPick={onPick} onHover={hover} />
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
        <Rescue session={session} layer="live" direct={direct} />
        <Network
          session={session}
          layer="live"
          tags={showTags && !comparing}
          xray={view === "network"}
          markers={showMarkers}
          nodesPickable={target === "node"}
          edgesPickable={target === "edge"}
          selectedNode={selectedNode}
          ranks={ranks}
          onPick={onPick}
          onHover={hover}
        />
      </group>
      {comparing && (
          <group ref={before} visible={false}>
            <Water session={session} view={view} layer="before" />
            <Cars session={session} layer="before" />
            <Rescue session={session} layer="before" direct={direct} />
            <Network
              session={session}
              layer="before"
              tags={false}
              xray={view === "network"}
              markers={showMarkers}
              nodesPickable={false}
              edgesPickable={false}
              selectedNode={null}
              ranks={NO_RANKS}
              onPick={onPick}
              onHover={hover}
            />
          </group>
      )}
      <RenderRig city={city} mirror={dressed} beforeRef={before} afterRef={after} comparing={comparing} />
      <HoverTiles city={city} cells={footprint} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={95}
        maxPolarAngle={Math.PI * 0.47}
        target={SHOTS.street.look}
      />
      <CameraMove shot={shot} />
      <Ready onReady={onReady} />
    </Canvas>
  );
}
