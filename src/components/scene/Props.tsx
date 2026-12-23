"use client";

/** Static low-poly dressing: buildings, trees, road markings, river, bridge. */
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { cellIndex, GRID_SIZE, ROAD_COLS, ROAD_ROWS } from "@/sim/cityGenerator";
import type { City } from "@/sim/types";
import { hasPriorityHit, type PickHandlers } from "./Terrain";
import { groundY, worldX, worldZ, type ViewMode } from "./shared";

interface Item {
  position: [number, number, number];
  scale: [number, number, number];
  rotationY?: number;
  colour: string;
}

function Instances({
  items,
  geometry,
  map,
  castShadow = false,
  ...events
}: {
  items: Item[];
  geometry: React.ReactNode;
  map?: THREE.Texture;
  castShadow?: boolean;
} & Pick<React.ComponentProps<"instancedMesh">, "onClick" | "onPointerMove" | "onPointerOut">) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const colour = new THREE.Color();
    items.forEach((item, i) => {
      dummy.position.set(...item.position);
      dummy.scale.set(...item.scale);
      dummy.rotation.set(0, item.rotationY ?? 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colour.set(item.colour));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[undefined, undefined, items.length]}
      castShadow={castShadow}
      receiveShadow
      {...events}
    >
      {geometry}
      <meshLambertMaterial map={map} />
    </instancedMesh>
  );
}

function windowTexture(): THREE.DataTexture {
  const w = 16;
  const h = 32;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const glass = x % 4 !== 0 && y % 4 > 1;
      data.set(glass ? [150, 175, 200, 255] : [255, 255, 255, 255], (y * w + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, w, h);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

const COMMERCIAL = ["#d9d4c7", "#c3ccd6", "#d6b99a", "#b9c7c0", "#e4e0d5"];
const HOUSES = ["#f1e3cb", "#e8d0b5", "#dfe5e8", "#f4efe4", "#e5cfc4"];
const ROOFS = ["#b4533c", "#8d4b3a", "#59677a", "#a86a3d"];
const pickFrom = (list: string[], t: number) => list[Math.floor(t * list.length) % list.length];

export function Buildings({
  city,
  view,
  onPick,
  onHover,
}: { city: City; view: ViewMode } & PickHandlers) {
  const windows = useMemo(() => windowTexture(), []);
  const { bodies, towers, flats, pitched } = useMemo(() => {
    const tintFor = (kind: "commercial" | "residential", tint: number) => {
      if (view === "network") return tint > 0.5 ? "#7c828b" : "#6b7079";
      if (view === "zoning") return kind === "commercial" ? "#a066d8" : "#8098ea";
      return pickFrom(kind === "commercial" ? COMMERCIAL : HOUSES, tint);
    };
    const bodies: Item[] = [];
    const towers: typeof city.buildings = [];
    const flats: Item[] = [];
    const pitched: Item[] = [];
    for (const b of city.buildings) {
      const x = Math.round(b.x);
      const z = Math.round(b.z);
      const base = groundY(city, x, z) - 0.2;
      const height = b.height + 0.2;
      const position: [number, number, number] = [worldX(b.x), base + height / 2, worldZ(b.z)];
      towers.push(b);
      bodies.push({ position, scale: [b.width, height, b.depth], colour: tintFor(b.kind, b.tint) });
      const top = base + height;
      if (b.kind === "residential") {
        pitched.push({
          position: [position[0], top + 0.17, position[2]],
          scale: [b.width, 0.34, b.depth],
          colour: view === "standard" ? pickFrom(ROOFS, (b.tint * 7) % 1) : tintFor(b.kind, 0),
        });
      } else {
        flats.push({
          position: [position[0], top + 0.04, position[2]],
          scale: [b.width * 1.04, 0.08, b.depth * 1.04],
          colour: view === "standard" ? "#8b939e" : tintFor(b.kind, 0),
        });
      }
    }
    return { bodies, towers, flats, pitched };
  }, [city, view]);

  const cellOf = (instance: number) =>
    cellIndex(Math.round(towers[instance].x), Math.round(towers[instance].z));

  return (
    <group>
      <Instances
        items={bodies}
        map={windows}
        castShadow
        geometry={<boxGeometry />}
        onClick={(e) => {
          if (e.delta > 5 || hasPriorityHit(e) || e.instanceId === undefined) return;
          e.stopPropagation();
          onPick({ type: "cell", index: cellOf(e.instanceId) });
        }}
        onPointerMove={(e) => {
          if (hasPriorityHit(e) || e.instanceId === undefined) return;
          e.stopPropagation();
          onHover({ type: "cell", index: cellOf(e.instanceId) });
        }}
        onPointerOut={() => onHover(null)}
      />
      <Instances items={flats} geometry={<boxGeometry />} />
      <Instances
        items={pitched}
        castShadow
        geometry={<coneGeometry args={[0.74, 1, 4, 1, false, Math.PI / 4]} />}
      />
    </group>
  );
}

export function Trees({ city, view }: { city: City; view: ViewMode }) {
  const { trunks, crowns } = useMemo(() => {
    const trunks: Item[] = [];
    const crowns: Item[] = [];
    city.trees.forEach((tree, i) => {
      const y = groundY(city, Math.round(tree.x), Math.round(tree.z));
      const s = tree.scale;
      const x = worldX(tree.x);
      const z = worldZ(tree.z);
      trunks.push({
        position: [x, y + 0.14 * s, z],
        scale: [s, s, s],
        colour: view === "network" ? "#4a4e55" : "#7a5a3a",
      });
      crowns.push({
        position: [x, y + 0.58 * s, z],
        scale: [s, s, s],
        rotationY: i,
        colour: view === "network" ? "#5d636b" : i % 3 ? "#3f8f46" : "#57a64a",
      });
    });
    return { trunks, crowns };
  }, [city, view]);

  return (
    <group>
      <Instances items={trunks} geometry={<cylinderGeometry args={[0.05, 0.07, 0.3, 5]} />} />
      <Instances items={crowns} castShadow geometry={<coneGeometry args={[0.32, 0.75, 6]} />} />
    </group>
  );
}

export function Streets({ city, view }: { city: City; view: ViewMode }) {
  const { dashes, river } = useMemo(() => {
    const dashes: Item[] = [];
    const river: Item[] = [];
    for (const cell of city.cells) {
      const { x, z, surface } = cell;
      if (surface === "river") {
        river.push({
          position: [worldX(x), -0.14, worldZ(z)],
          scale: [1, 0.1, 1],
          colour: view === "network" ? "#1f4a6b" : "#3d93c4",
        });
      }
      if (surface !== "road") continue;
      const y = groundY(city, x, z) + 0.015;
      const onRow = ROAD_ROWS.includes(z);
      const onCol = ROAD_COLS.includes(x);
      if (onRow === onCol) continue; // junctions and the roundabout stay unmarked
      // Twin-row arterials get one centre line on the shared edge.
      if (z === 34 || x === 39) continue;
      const arterial = onRow ? z === 33 : x === 38;
      dashes.push({
        position: onRow
          ? [worldX(x), y, worldZ(z) + (arterial ? 0.5 : 0)]
          : [worldX(x) + (arterial ? 0.5 : 0), y, worldZ(z)],
        scale: onRow ? [0.5, 0.02, 0.07] : [0.07, 0.02, 0.5],
        colour: arterial ? "#f2c94c" : "#e8ecf0",
      });
    }
    return { dashes, river };
  }, [city, view]);

  const { x, z, radius } = city.roundabout;
  const islandY = city.cells[cellIndex(x, Math.floor(z))].terrainHeight * 0.55;
  const bridgeZ = worldZ(33.5);
  const muted = view === "network";

  return (
    <group>
      <Instances items={dashes} geometry={<boxGeometry />} />
      <Instances items={river} geometry={<boxGeometry />} />
      <group position={[worldX(x), islandY, worldZ(z)]}>
        <mesh position={[0, 0.12, 0]} receiveShadow>
          <cylinderGeometry args={[1.35, 1.45, 0.3, 24]} />
          <meshLambertMaterial color={muted ? "#565b63" : "#6fae57"} />
        </mesh>
        <mesh position={[0, 0.9, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.2, 1.4, 6]} />
          <meshLambertMaterial color={muted ? "#8a9098" : "#e9e4d6"} />
        </mesh>
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius - 0.95, radius - 0.85, 40]} />
          <meshBasicMaterial color="#e8ecf0" transparent opacity={0.6} />
        </mesh>
      </group>
      {/* Arterial bridge over the outfall river. */}
      <group position={[worldX(Math.min(GRID_SIZE - 3.5, 60)), 0.62, bridgeZ]}>
        <mesh castShadow>
          <boxGeometry args={[6.2, 0.22, 2.1]} />
          <meshLambertMaterial color={muted ? "#4a5059" : "#59606a"} />
        </mesh>
        {[-1.1, 1.1].map((dz) => (
          <mesh key={dz} position={[0, 0.2, dz]}>
            <boxGeometry args={[6.2, 0.2, 0.1]} />
            <meshLambertMaterial color={muted ? "#6d727a" : "#c9ced6"} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
