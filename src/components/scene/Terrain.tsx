"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { City, Surface } from "@/sim/types";
import { seededRandom } from "@/sim/cityGenerator";
import {
  cellCorners,
  cellFromPoint,
  cornerCells,
  HALF,
  Y_SCALE,
  type Pick,
  type ViewMode,
} from "./shared";

const COLOURS: Record<ViewMode, Record<Surface, string>> = {
  standard: {
    road: "#4b525c",
    commercial: "#bdb6a8",
    residential: "#a7bd86",
    park: "#66a84f",
    open: "#8cae62",
    river: "#4f6355",
  },
  network: {
    road: "#3a404a",
    commercial: "#6d727a",
    residential: "#636870",
    park: "#565b63",
    open: "#50555d",
    river: "#2c323b",
  },
  zoning: {
    road: "#3f55b8",
    commercial: "#8b4fc4",
    residential: "#6f86dd",
    park: "#2fae55",
    open: "#63bd63",
    river: "#1e5f92",
  },
};

export interface PickHandlers {
  onPick: (pick: Pick) => void;
  onHover: (pick: Pick | null) => void;
}

/** Nodes and pipes win over whatever ground or building is in front of them. */
export const hasPriorityHit = (e: ThreeEvent<MouseEvent | PointerEvent>) =>
  e.intersections.some((i) => i.object.userData.pick);

export function Terrain({
  city,
  view,
  onPick,
  onHover,
}: { city: City; view: ViewMode } & PickHandlers) {
  const geometry = useMemo(() => {
    const corners = cornerCells();
    const heights = corners.map(
      (cells) => cells.reduce((s, i) => s + city.cells[i].terrainHeight, 0) / cells.length,
    );
    const positions = new Float32Array(city.cells.length * 18);
    let p = 0;
    for (const cell of city.cells) {
      for (const [cx, cz, id] of cellCorners(cell.x, cell.z)) {
        positions[p++] = cx - HALF - 0.5;
        positions[p++] = heights[id] * Y_SCALE;
        positions[p++] = cz - HALF - 0.5;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return g;
  }, [city]);

  const coloured = useMemo(() => {
    const rand = seededRandom(7);
    const colours = new Float32Array(city.cells.length * 18);
    const colour = new THREE.Color();
    city.cells.forEach((cell, i) => {
      colour.set(COLOURS[view][cell.surface]);
      colour.multiplyScalar(cell.surface === "road" ? 1 : 0.94 + rand() * 0.12);
      for (let v = 0; v < 6; v++) colour.toArray(colours, i * 18 + v * 3);
    });
    const g = geometry.clone();
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    return g;
  }, [city, geometry, view]);

  return (
    <group>
      <mesh
        geometry={coloured}
        receiveShadow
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
      >
        <meshLambertMaterial
          vertexColors
          transparent={view === "network"}
          opacity={view === "network" ? 0.72 : 1}
        />
      </mesh>
      {/* Plinth under the ward, like a city-builder map tile. */}
      <mesh position={[0, -2.2, 0]}>
        <boxGeometry args={[64, 2, 64]} />
        <meshLambertMaterial color={view === "network" ? "#171b22" : "#6b5a48"} />
      </mesh>
    </group>
  );
}
