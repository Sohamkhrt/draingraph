"use client";

/** A red line over the street along every pipe that can't take any more. */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Layer, Session } from "@/sim/session";
import { groundY, worldX, worldZ } from "./shared";

export function FullPipes({ session, layer }: { session: Session; layer: Layer }) {
  const group = useRef<THREE.Group>(null);
  const pipes = useMemo(() => {
    const at = (id: string) => {
      const n = session.city.nodes.find((node) => node.id === id)!;
      return new THREE.Vector3(worldX(n.x), groundY(session.city, n.x, n.z) + 0.6, worldZ(n.z));
    };
    return session.city.edges.map((edge) => {
      const from = at(edge.from);
      const direction = at(edge.to).sub(from);
      const length = direction.length();
      const dashes = Math.max(2, Math.round(length / 1.4));
      return {
        id: edge.id,
        quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()),
        dashes: Array.from({ length: dashes }, (_, i) => from.clone().addScaledVector(direction, (i + 0.5) / dashes)),
        dash: (length / dashes) * 0.6,
      };
    });
  }, [session]);

  useFrame(() => {
    const full = new Set(session.fullPipes(layer));
    group.current!.children.forEach((pipe, i) => (pipe.visible = full.has(pipes[i].id)));
  });

  return (
    <group ref={group} userData={{ noMirror: true }}>
      {pipes.map((pipe) => (
        <group key={pipe.id} visible={false}>
          {pipe.dashes.map((p, i) => (
            <mesh key={i} position={p} quaternion={pipe.quaternion} renderOrder={14} raycast={() => null}>
              <cylinderGeometry args={[0.2, 0.2, pipe.dash, 6]} />
              <meshBasicMaterial color="#ff4d3d" depthTest={false} transparent />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
