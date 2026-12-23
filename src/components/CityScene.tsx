"use client";

import { useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { Group } from "three";
import { patchCells } from "@/sim/interventions";
import type { Session } from "@/sim/session";
import type { Intervention } from "@/sim/types";
import { CompareRenderer } from "./scene/Compare";
import { Network } from "./scene/Network";
import { Buildings, Streets, Trees } from "./scene/Props";
import { Terrain } from "./scene/Terrain";
import { Water } from "./scene/Water";
import { HoverTiles, Works } from "./scene/Works";
import type { Pick, ViewMode } from "./scene/shared";

export interface CitySceneProps {
  session: Session;
  view: ViewMode;
  /** What a click currently targets. */
  target: "tile" | "node" | "edge" | "none";
  showMarkers: boolean;
  selectedNode: string | null;
  ranks: Record<string, number>;
  interventions: Intervention[];
  /** Show the do-nothing run beside the live one. */
  comparing: boolean;
  onPick: (pick: Pick) => void;
  onHover: (pick: Pick | null) => void;
}

const NO_RANKS: Record<string, number> = {};

export default function CityScene({
  session,
  view,
  target,
  showMarkers,
  selectedNode,
  ranks,
  interventions,
  comparing,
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

  const sky = view === "network" ? "#1b2230" : "#bcd9ee";

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ position: [18, 44, 42], fov: 42, near: 1, far: 400 }}
      style={{ cursor: target === "none" ? "grab" : "crosshair" }}
    >
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, 90, 190]} />
      <hemisphereLight args={["#dff0ff", "#7d6a52", view === "network" ? 1.1 : 1.35]} />
      <directionalLight
        position={[34, 46, 18]}
        intensity={view === "network" ? 0.7 : 1.7}
        color="#fff1d6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-48}
        shadow-camera-right={48}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
        shadow-camera-far={140}
        shadow-bias={-0.0006}
      />
      <Terrain city={city} view={view} onPick={onPick} onHover={hover} />
      <Streets city={city} view={view} />
      <Buildings city={city} view={view} onPick={onPick} onHover={hover} />
      <Trees city={city} view={view} />
      <group ref={after}>
        <Works city={city} works={interventions} />
        <Water session={session} view={view} layer="live" />
        <Network
          session={session}
          layer="live"
          tags={!comparing}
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
        <>
          <group ref={before} visible={false}>
            <Water session={session} view={view} layer="before" />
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
          <CompareRenderer beforeRef={before} afterRef={after} />
        </>
      )}
      <HoverTiles city={city} cells={footprint} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={12}
        maxDistance={120}
        maxPolarAngle={Math.PI * 0.44}
        target={[2, 0, 2]}
      />
    </Canvas>
  );
}
