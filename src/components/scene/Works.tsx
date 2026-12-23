"use client";

/** Surface works (permeable paving, rain gardens) and the hover footprint. */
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
        <group
          key={n}
          position={[worldX(cell.x), groundY(city, cell.x, cell.z) + 0.04, worldZ(cell.z)]}
        >
          <mesh>
            <boxGeometry args={[0.94, 0.06, 0.94]} />
            <meshLambertMaterial color={swale ? "#2f7d4f" : n % 2 ? "#3fb8af" : "#7fd6cd"} />
          </mesh>
          {swale &&
            [-0.24, 0.24].map((o) => (
              <mesh key={o} position={[o, 0.14, -o]}>
                <coneGeometry args={[0.13, 0.26, 5]} />
                <meshLambertMaterial color="#8fe08a" />
              </mesh>
            ))}
        </group>
      ))}
    </group>
  );
}

export function Works({ city, works }: { city: City; works: Intervention[] }) {
  return (
    <group>
      {works
        .filter((w) => w.kind === "pavement" || w.kind === "bioswale")
        .map((w) => (
          <Patch
            key={`${w.kind}-${w.target}`}
            city={city}
            centre={Number(w.target)}
            swale={w.kind === "bioswale"}
          />
        ))}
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
    <instancedMesh ref={ref} args={[undefined, undefined, 9]} frustumCulled={false} renderOrder={8}>
      <boxGeometry args={[0.96, 0.08, 0.96]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.45} depthTest={false} />
    </instancedMesh>
  );
}
