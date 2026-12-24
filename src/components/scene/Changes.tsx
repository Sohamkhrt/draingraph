"use client";

/** What the proposal adds to the ground: green sponge blocks, and the tanks already there. */
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { blockCells } from "@/sim/concept";
import type { City, Intervention } from "@/sim/types";
import { groundY, worldX, worldZ } from "./shared";

export function Changes({ city, works }: { city: City; works: Intervention[] }) {
  const cells = useMemo(
    () => works.filter((w) => w.kind === "sponge").flatMap((w) => blockCells(Number(w.target))),
    [works],
  );
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    o.rotation.x = -Math.PI / 2;
    cells.forEach((c, i) => {
      const cell = city.cells[c];
      o.position.set(worldX(cell.x), groundY(city, cell.x, cell.z) + 0.07, worldZ(cell.z));
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [city, cells]);

  return (
    <group userData={{ noMirror: true }}>
      {cells.length > 0 && (
        <instancedMesh
          key={cells.length}
          ref={ref}
          args={[undefined, undefined, cells.length]}
          frustumCulled={false}
          raycast={() => null}
        >
          <planeGeometry args={[0.92, 0.92]} />
          <meshBasicMaterial color="#4ade80" transparent opacity={0.38} depthWrite={false} />
        </instancedMesh>
      )}
      {works
        .filter((w) => w.kind === "tank")
        .map((w) => {
          const node = city.nodes.find((n) => n.id === w.target)!;
          return (
            <mesh
              key={w.target}
              position={[worldX(node.x), groundY(city, node.x, node.z) + 0.3, worldZ(node.z)]}
              raycast={() => null}
            >
              <cylinderGeometry args={[1.3, 1.3, 0.6, 20]} />
              <meshLambertMaterial color="#a78bfa" emissive="#4c2f91" />
            </mesh>
          );
        })}
    </group>
  );
}
