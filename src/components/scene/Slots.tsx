"use client";

/** Glowing build sites for the active tool, and beacons on trouble spots. */
import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sitesFor } from "@/sim/game";
import { INTERVENTION_INFO, PATCH_RADIUS } from "@/sim/interventions";
import type { Session } from "@/sim/session";
import type { City, InterventionKind } from "@/sim/types";
import { Label } from "./Rescue";
import { groundY, worldX, worldZ } from "./shared";

const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];

function sitePosition(city: City, kind: InterventionKind, target: string) {
  const node = (id: string) => city.nodes.find((n) => n.id === id)!;
  const at = (x: number, z: number) => new THREE.Vector3(worldX(x), groundY(city, x, z) + 0.35, worldZ(z));
  if (INTERVENTION_INFO[kind].target === "tile") {
    const cell = city.cells[Number(target)];
    return { centre: at(cell.x, cell.z), ends: null };
  }
  if (kind === "culvert") {
    const edge = city.edges.find((e) => e.id === target)!;
    const a = at(node(edge.from).x, node(edge.from).z);
    const b = at(node(edge.to).x, node(edge.to).z);
    return { centre: a.clone().add(b).multiplyScalar(0.5), ends: [a, b] as const };
  }
  return { centre: at(node(target).x, node(target).z), ends: null };
}

function Slot({
  city,
  kind,
  target,
  filled,
  onPick,
  onHover,
}: {
  city: City;
  kind: InterventionKind;
  target: string;
  filled: boolean;
  onPick: (target: string) => void;
  onHover: (target: string | null) => void;
}) {
  const [hot, setHot] = useState(false);
  const ring = useRef<THREE.Group>(null);
  const { centre, ends } = useMemo(() => sitePosition(city, kind, target), [city, kind, target]);
  const tile = INTERVENTION_INFO[kind].target === "tile";
  const radius = tile ? PATCH_RADIUS + 0.35 : 1.5;
  const colour = filled ? "#10b981" : hot ? "#ffffff" : "#22d3ee";

  useFrame(({ clock }) => {
    const pulse = filled || hot ? 1 : 1 + 0.07 * Math.sin(clock.elapsedTime * 3 + centre.x);
    ring.current!.scale.setScalar(hot ? 1.12 : pulse);
  });

  const pipe = useMemo(() => {
    if (!ends) return null;
    const direction = ends[1].clone().sub(ends[0]);
    return {
      length: direction.length(),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
    };
  }, [ends]);

  return (
    <group>
      {pipe && (
        <mesh position={centre} quaternion={pipe.quaternion} renderOrder={15} raycast={() => null}>
          <cylinderGeometry args={[0.22, 0.22, pipe.length, 8]} />
          <meshBasicMaterial color={colour} transparent opacity={filled ? 0.9 : 0.55} depthTest={false} />
        </mesh>
      )}
      <group position={centre}>
        <group ref={ring}>
          <mesh rotation={FLAT} renderOrder={16} raycast={() => null}>
            <ringGeometry args={[radius * 0.82, radius, tile ? 4 : 32, 1, tile ? Math.PI / 4 : 0]} />
            <meshBasicMaterial color={colour} transparent opacity={0.95} depthTest={false} />
          </mesh>
          <mesh rotation={FLAT} renderOrder={15} raycast={() => null}>
            <circleGeometry args={[radius * 0.82, tile ? 4 : 32, tile ? Math.PI / 4 : 0]} />
            <meshBasicMaterial color={colour} transparent opacity={hot ? 0.4 : 0.16} depthTest={false} />
          </mesh>
        </group>
        <mesh
          rotation={FLAT}
          onClick={(e) => {
            if (e.delta > 6) return;
            e.stopPropagation();
            onPick(target);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHot(true);
            onHover(target);
          }}
          onPointerOut={() => {
            setHot(false);
            onHover(null);
          }}
        >
          <circleGeometry args={[Math.max(radius, 2), 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

export function Slots({
  session,
  kind,
  onPick,
  onHover,
}: {
  session: Session;
  kind: InterventionKind;
  onPick: (target: string) => void;
  onHover: (target: string | null) => void;
}) {
  return (
    <group userData={{ noMirror: true }}>
      {sitesFor(kind).map((target) => (
        <Slot
          key={`${kind}-${target}`}
          city={session.city}
          kind={kind}
          target={target}
          filled={session.interventions.some((w) => w.kind === kind && w.target === target)}
          onPick={onPick}
          onHover={onHover}
        />
      ))}
    </group>
  );
}

/** Red pulse on a choked drain (click to send a crew) or a junction that is overflowing. */
function Beacon({
  session,
  index,
  choke,
  onDispatch,
}: {
  session: Session;
  index: number;
  choke: number;
  onDispatch: (nodeId: string) => void;
}) {
  const node = session.city.nodes[index];
  const group = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const y = groundY(session.city, node.x, node.z) + 0.4;

  useFrame(({ clock }) => {
    const flooded = session.state.nodes[index].surcharge > 0.3;
    group.current!.visible = choke > 0 || flooded;
    rings.current!.children.forEach((ring, i) => {
      const t = (clock.elapsedTime * 0.8 + i * 0.5) % 1;
      ring.scale.setScalar(0.6 + t * (choke > 0 ? 3.2 : 2));
      ((ring as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
    });
  });

  return (
    <group ref={group} position={[worldX(node.x), y, worldZ(node.z)]} visible={false}>
      <group ref={rings}>
        {[0, 1].map((i) => (
          <mesh key={i} rotation={FLAT} renderOrder={17} raycast={() => null}>
            <ringGeometry args={[0.8, 1, 32]} />
            <meshBasicMaterial color="#f43f5e" transparent depthTest={false} />
          </mesh>
        ))}
      </group>
      {choke > 0 && (
        <>
          <Label
            text={`Choked ${Math.round(choke * 100)}% · tap to clear`}
            position={[0, 2.2, 0]}
            background="rgba(180,83,9,0.95)"
            size={0.03}
          />
          <mesh
            position={[0, 1, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onDispatch(node.id);
            }}
            onPointerOver={() => (document.body.style.cursor = "pointer")}
            onPointerOut={() => (document.body.style.cursor = "")}
          >
            <sphereGeometry args={[2.4, 12, 12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </>
      )}
    </group>
  );
}

export function Beacons({ session, onDispatch }: { session: Session; onDispatch: (nodeId: string) => void }) {
  const { blockages } = session.layer("live");
  return (
    <group userData={{ noMirror: true }}>
      {session.city.nodes.map((node, i) => (
        <Beacon key={node.id} session={session} index={i} choke={blockages[node.id] ?? 0} onDispatch={onDispatch} />
      ))}
    </group>
  );
}
