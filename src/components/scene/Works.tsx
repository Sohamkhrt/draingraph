"use client";

/** What the player has built, in the same colours as the tool cards. */
import { patchCells } from "@/sim/interventions";
import type { City, Intervention } from "@/sim/types";
import * as THREE from "three";
import { groundY, worldX, worldZ } from "./shared";

function Patch({ city, centre }: { city: City; centre: number }) {
  const cells = patchCells(city, centre).map((i) => city.cells[i]);
  return (
    <group>
      {cells.map((cell, n) => (
        <group key={n} position={[worldX(cell.x), groundY(city, cell.x, cell.z) + 0.05, worldZ(cell.z)]}>
          <mesh raycast={() => null}>
            <boxGeometry args={[0.94, 0.08, 0.94]} />
            <meshLambertMaterial color="#2f8d55" emissive="#0f4a2a" />
          </mesh>
          {[-0.24, 0.24].map((o) => (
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

/** A drum standing for the tank under the junction. */
function Tank({ city, id }: { city: City; id: string }) {
  const node = city.nodes.find((n) => n.id === id)!;
  return (
    <group position={[worldX(node.x), groundY(city, node.x, node.z), worldZ(node.z)]}>
      <mesh position={[0, 0.3, 0]} raycast={() => null}>
        <cylinderGeometry args={[1.3, 1.3, 0.6, 20]} />
        <meshLambertMaterial color="#a78bfa" emissive="#4c2f91" />
      </mesh>
    </group>
  );
}

/** A thick line over the street along the pipe that was made bigger. */
function Pipe({ city, id }: { city: City; id: string }) {
  const [from, to] = id.split("-").map((end) => {
    const n = city.nodes.find((node) => node.id === end)!;
    return new THREE.Vector3(worldX(n.x), groundY(city, n.x, n.z) + 0.3, worldZ(n.z));
  });
  const direction = to.clone().sub(from);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return (
    <mesh position={from.clone().add(to).multiplyScalar(0.5)} quaternion={turn} raycast={() => null}>
      <cylinderGeometry args={[0.45, 0.45, direction.length(), 8]} />
      <meshLambertMaterial color="#fb923c" emissive="#7a3a06" />
    </mesh>
  );
}

export function Works({ city, works }: { city: City; works: Intervention[] }) {
  return (
    // The mirror image is shared by both sides of the split view, so works stay out of it.
    <group userData={{ noMirror: true }}>
      {works.map((w) =>
        w.kind === "bioswale" ? (
          <Patch key={w.target} city={city} centre={Number(w.target)} />
        ) : w.kind === "tank" ? (
          <Tank key={w.target} city={city} id={w.target} />
        ) : (
          <Pipe key={w.target} city={city} id={w.target} />
        ),
      )}
    </group>
  );
}
