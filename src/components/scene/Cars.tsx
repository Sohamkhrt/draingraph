"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Layer, Session } from "@/sim/session";
import { VEHICLES } from "@/sim/traffic";
import { glowTexture, groundAt, pointAlong, UNIT, Y_SCALE } from "./shared";
import { RAISED_LIFT } from "./Works";

/** Cars are drawn about twice life size so they read from the air. */
const PAINT = ["#d9d4c6", "#2b2d31", "#8d1f1f", "#c7a02c", "#31485f", "#8f9499", "#c7a02c"];

/** Traffic with headlights. Stranded cars float, tilt and blink their hazards. */
export function Cars({ session, layer }: { session: Session; layer: Layer }) {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const roofs = useRef<THREE.InstancedMesh>(null);
  const { lights, heading, o } = useMemo(() => {
    const lights = new THREE.BufferGeometry();
    lights.setAttribute("position", new THREE.BufferAttribute(new Float32Array(VEHICLES * 6), 3));
    lights.setAttribute("color", new THREE.BufferAttribute(new Float32Array(VEHICLES * 6), 3));
    return { lights, heading: new Float32Array(VEHICLES).fill(NaN), o: new THREE.Object3D() };
  }, []);
  const painted = useRef(false);

  useFrame(({ clock }) => {
    const { city } = session;
    const { traffic, state, raised } = session.layer(layer);
    const position = lights.attributes.position as THREE.BufferAttribute;
    const colour = lights.attributes.color as THREE.BufferAttribute;
    const t = clock.elapsedTime;
    for (let v = 0; v < VEHICLES; v++) {
      const street = city.streets[traffic.street[v]];
      const forward = traffic.forward[v] === 1;
      const p = pointAlong(street.points, forward ? traffic.along[v] : street.length - traffic.along[v]);
      const want = forward ? p.angle : p.angle + Math.PI;
      if (Number.isNaN(heading[v])) heading[v] = want;
      let turn = want - heading[v];
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const stuck = traffic.stranded[v] === 1;
      heading[v] += stuck ? 0 : turn * 0.18;
      const a = heading[v];
      // Keep left, as in India.
      const x = p.x * UNIT + Math.cos(a) * 0.11;
      const z = p.z * UNIT - Math.sin(a) * 0.11;
      const cell = Math.min(79, Math.max(0, Math.floor(z + 40))) * 80 + Math.min(79, Math.max(0, Math.floor(x + 40)));
      const depth = state.waterDepth[cell];
      const float = Math.max(0, depth - 0.35) * Y_SCALE;
      const y = groundAt(city, x, z) + float + (raised[cell] ? RAISED_LIFT : 0) + 0.02;
      o.position.set(x, y + 0.055 + (stuck ? Math.sin(t * 1.4 + v) * 0.01 : 0), z);
      o.rotation.set(stuck ? 0.09 * Math.sin(v + t * 0.7) : 0, a, stuck ? 0.12 * Math.cos(v * 2 + t * 0.6) : 0, "YXZ");
      o.updateMatrix();
      bodies.current!.setMatrixAt(v, o.matrix);
      o.position.y += 0.07;
      o.updateMatrix();
      roofs.current!.setMatrixAt(v, o.matrix);
      const fx = Math.sin(a) * 0.24;
      const fz = Math.cos(a) * 0.24;
      position.setXYZ(v * 2, x + fx, y + 0.07, z + fz);
      position.setXYZ(v * 2 + 1, x - fx, y + 0.07, z - fz);
      if (stuck) {
        const on = Math.sin(t * 5 + v) > 0 ? 1 : 0.08;
        colour.setXYZ(v * 2, on, on * 0.42, 0);
        colour.setXYZ(v * 2 + 1, on, on * 0.42, 0);
      } else {
        colour.setXYZ(v * 2, 1, 0.92, 0.74);
        colour.setXYZ(v * 2 + 1, 0.75, 0.05, 0.03);
      }
      if (!painted.current) bodies.current!.setColorAt(v, new THREE.Color(PAINT[v % PAINT.length]));
    }
    if (!painted.current && bodies.current!.instanceColor) bodies.current!.instanceColor.needsUpdate = true;
    painted.current = true;
    bodies.current!.instanceMatrix.needsUpdate = true;
    roofs.current!.instanceMatrix.needsUpdate = true;
    position.needsUpdate = true;
    colour.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, VEHICLES]} frustumCulled={false} raycast={() => null}>
        <boxGeometry args={[0.17, 0.09, 0.4]} />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={roofs} args={[undefined, undefined, VEHICLES]} frustumCulled={false} raycast={() => null}>
        <boxGeometry args={[0.145, 0.06, 0.22]} />
        <meshLambertMaterial color="#15181d" />
      </instancedMesh>
      <points geometry={lights} frustumCulled={false} renderOrder={3} raycast={() => null}>
        <pointsMaterial
          map={glowTexture()}
          vertexColors
          size={0.62}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
