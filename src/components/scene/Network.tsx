"use client";

/** Manholes and storm pipes, coloured live by hydraulic load. */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TANK_VOLUME } from "@/sim/interventions";
import type { Layer, Session } from "@/sim/session";
import type { DrainNode, PipeEdge } from "@/sim/types";
import { groundY, loadColour, worldX, worldZ } from "./shared";

interface Props {
  session: Session;
  layer: Layer;
  /** Show underground pipes through the ground. */
  xray: boolean;
}

export function Network(props: Props) {
  const { session } = props;
  const byId = useMemo(
    () => new Map(session.city.nodes.map((n, i) => [n.id, { node: n, index: i }])),
    [session],
  );
  return (
    // Pipes lie below the street, so the mirror would show them through the water.
    <group userData={{ noMirror: true }}>
      {session.city.edges.map((edge) => (
        <Pipe key={edge.id} edge={edge} from={byId.get(edge.from)!} to={byId.get(edge.to)!.node} {...props} />
      ))}
      {session.city.nodes.map((node, i) => (
        <Manhole key={node.id} node={node} index={i} {...props} />
      ))}
    </group>
  );
}

function Pipe({
  edge,
  from,
  to,
  session,
  layer,
  xray,
}: Props & { edge: PipeEdge; from: { node: DrainNode; index: number }; to: DrainNode }) {
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const upgraded = session.layer(layer).works.some((w) => w.kind === "culvert" && w.target === edge.id);

  const { start, end, mid, quaternion, length } = useMemo(() => {
    const lift = xray ? 0.45 : -0.8;
    const at = (n: DrainNode) =>
      new THREE.Vector3(worldX(n.x), groundY(session.city, n.x, n.z) + lift, worldZ(n.z));
    const start = at(from.node);
    const end = at(to);
    const direction = end.clone().sub(start);
    return {
      start,
      end,
      mid: start.clone().add(end).multiplyScalar(0.5),
      length: direction.length(),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
    };
  }, [session, from, to, xray]);

  useFrame(({ clock }) => {
    const { state: run, blockages } = session.layer(layer);
    const state = run.nodes[from.index];
    material.current?.color.set(loadColour(state.load, blockages[from.node.id] ?? 0));
    if (pulse.current) {
      pulse.current.visible = xray && state.load > 0.02;
      pulse.current.position.lerpVectors(start, end, (clock.elapsedTime * 0.45) % 1);
    }
  });

  if (!xray && !upgraded) return null;
  const radius = upgraded ? 0.38 : 0.2;

  return (
    <group>
      <mesh position={mid} quaternion={quaternion} renderOrder={10}>
        {upgraded ? (
          <boxGeometry args={[radius * 2, length, radius * 2]} />
        ) : (
          <cylinderGeometry args={[radius, radius, length, 8]} />
        )}
        <meshBasicMaterial ref={material} depthTest={!xray} transparent opacity={0.92} />
      </mesh>
      {upgraded && (
        <mesh position={mid} quaternion={quaternion} renderOrder={11}>
          <boxGeometry args={[radius * 2.5, length * 0.98, radius * 2.5]} />
          <meshBasicMaterial color="#06b6d4" wireframe depthTest={!xray} />
        </mesh>
      )}
      <mesh ref={pulse} renderOrder={12}>
        <sphereGeometry args={[radius * 1.5, 8, 8]} />
        <meshBasicMaterial color="#e6fbff" depthTest={false} transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

function Manhole({ node, index, session, layer, xray }: Props & { node: DrainNode; index: number }) {
  const disc = useRef<THREE.MeshBasicMaterial>(null);
  const geyser = useRef<THREE.Mesh>(null);
  const tankFill = useRef<THREE.Mesh>(null);
  const y = groundY(session.city, node.x, node.z);
  const hasTank = session.layer(layer).works.some((w) => w.kind === "tank" && w.target === node.id);

  useFrame(({ clock }) => {
    const { state: run, blockages } = session.layer(layer);
    const state = run.nodes[index];
    disc.current?.color.set(xray ? loadColour(state.load, blockages[node.id] ?? 0) : "#23272e");
    if (geyser.current) {
      geyser.current.visible = state.surcharge > 0.05;
      const s = 0.8 + 0.25 * Math.sin(clock.elapsedTime * 8 + index);
      geyser.current.scale.set(s, Math.min(2, 0.4 + state.surcharge / 3) * s, s);
    }
    if (tankFill.current) {
      const fill = Math.max(0.03, run.tankStored[index] / TANK_VOLUME);
      tankFill.current.scale.y = fill;
      tankFill.current.position.y = -1.9 + fill * 0.75;
    }
  });

  return (
    <group position={[worldX(node.x), y, worldZ(node.z)]}>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.36, 0.36, 0.06, 12]} />
        <meshBasicMaterial ref={disc} color="#23272e" />
      </mesh>
      <mesh ref={geyser} position={[0, 0.5, 0]} visible={false}>
        <coneGeometry args={[0.35, 1, 8]} />
        <meshBasicMaterial color="#bfeaff" transparent opacity={0.75} depthWrite={false} />
      </mesh>
      {hasTank && (
        <group>
          <mesh position={[0, -1.15, 0]} renderOrder={9}>
            <cylinderGeometry args={[1.5, 1.5, 1.5, 20, 1, true]} />
            <meshBasicMaterial color="#06b6d4" wireframe transparent opacity={0.5} depthTest={!xray} />
          </mesh>
          <mesh ref={tankFill} position={[0, -1.15, 0]} renderOrder={9}>
            <cylinderGeometry args={[1.4, 1.4, 1.5, 20]} />
            <meshBasicMaterial color="#1b7fd1" transparent opacity={0.7} depthTest={!xray} />
          </mesh>
          <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.4, 0.14, 6, 28]} />
            <meshBasicMaterial color="#06b6d4" />
          </mesh>
        </group>
      )}
    </group>
  );
}
