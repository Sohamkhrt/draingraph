"use client";

/** Surface works (paving, rain gardens) and the hover footprint. */
import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { patchCells } from "@/sim/interventions";
import type { City, Intervention } from "@/sim/types";
import { groundY, worldX, worldZ } from "./shared";

function Patch({ city, centre, swale }: { city: City; centre: number; swale: boolean }) {
  const cells = patchCells(city, centre).map((i) => city.cells[i]);
  return (
    <group>
      {cells.map((cell, n) => (
        <group key={n} position={[worldX(cell.x), groundY(city, cell.x, cell.z) + 0.05, worldZ(cell.z)]}>
          <mesh raycast={() => null}>
            <boxGeometry args={[0.94, 0.08, 0.94]} />
            <meshLambertMaterial
              color={swale ? "#2f8d55" : n % 2 ? "#3fb8af" : "#7fd6cd"}
              emissive={swale ? "#0f4a2a" : "#12504c"}
            />
          </mesh>
          {swale &&
            [-0.24, 0.24].map((o) => (
              <mesh key={o} position={[o, 0.18, -o]} raycast={() => null}>
                <icosahedronGeometry args={[0.17, 0]} />
                <meshLambertMaterial color="#6fd07a" emissive="#1c5a2c" />
              </mesh>
            ))}
        </group>
      ))}
    </group>
  );
}

export function Works({ city, works }: { city: City; works: Intervention[] }) {
  return (
    // The mirror image is shared by both sides of the split view, so works stay out of it.
    <group userData={{ noMirror: true }}>
      {works.map((w) =>
        w.kind === "pavement" || w.kind === "bioswale" ? (
          <Patch key={`${w.kind}-${w.target}`} city={city} centre={Number(w.target)} swale={w.kind === "bioswale"} />
        ) : null,
      )}
    </group>
  );
}

export function HoverTiles({ city, cells }: { city: City; cells: number[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    cells.forEach((i, n) => {
      const cell = city.cells[i];
      matrix.setPosition(worldX(cell.x), groundY(city, cell.x, cell.z) + 0.2, worldZ(cell.z));
      mesh.setMatrixAt(n, matrix);
    });
    mesh.count = cells.length;
    mesh.instanceMatrix.needsUpdate = true;
  }, [city, cells]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 25]} frustumCulled={false} renderOrder={8} raycast={() => null}>
      <boxGeometry args={[0.96, 0.08, 0.96]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.45} depthTest={false} />
    </instancedMesh>
  );
}
