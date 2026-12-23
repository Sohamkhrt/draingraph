"use client";

import { useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { Group } from "three";
import { patchCells } from "@/sim/interventions";
import type { Session } from "@/sim/session";
import type { Intervention } from "@/sim/types";
import { Cars } from "./scene/Cars";
import { Buildings, Flyovers, Lamps, Trains, Trees } from "./scene/CityBlocks";
import { Ground } from "./scene/Ground";
import { Network } from "./scene/Network";
import { RenderRig } from "./scene/RenderRig";
import { Rescue } from "./scene/Rescue";
import { Storm } from "./scene/Storm";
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

  const dressed = view === "standard";

  return (
    <Canvas
      dpr={[1, 1.5]}
      gl={{ powerPreference: "high-performance" }}
      camera={{ position: [-13.5, 8.2, 19], fov: 40, near: 0.3, far: 320 }}
      style={{ cursor: target === "none" ? "grab" : "crosshair" }}
    >
      <Storm session={session} view={view} />
      <Ground city={city} view={view} onPick={onPick} onHover={hover} />
      <Buildings city={city} view={view} />
      <Flyovers city={city} />
      {dressed && (
        <>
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
          <group ref={before} visible={false}>
            <Water session={session} view={view} layer="before" />
            <Cars session={session} layer="before" />
            <Rescue session={session} layer="before" />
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
        target={[-3, 0.8, 1.5]}
      />
    </Canvas>
  );
}
