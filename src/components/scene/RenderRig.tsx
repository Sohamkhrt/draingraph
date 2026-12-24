"use client";

import { useEffect, useMemo, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { City } from "@/sim/types";
/** The low point of the flooded bowl at Hindmata, metres from the ward centre. */
const BOWL = { x: -60, z: 50 };
import { groundAt, stormUniforms, UNIT } from "./shared";

/**
 * Takes over rendering. Each frame it draws the city upside down into a small
 * texture (what the flood and wet roads reflect), then the real view: once, or
 * twice with the do-nothing ward on the left, or below on an upright phone.
 */
export function RenderRig({
  city,
  mirror,
  beforeRef,
  afterRef,
  comparing,
}: {
  city: City;
  mirror: boolean;
  beforeRef: RefObject<THREE.Group | null>;
  afterRef: RefObject<THREE.Group | null>;
  comparing: boolean;
}) {
  const gl = useThree((s) => s.gl);
  const { target, eye, level } = useMemo(
    () => ({
      target: new THREE.WebGLRenderTarget(640, 360, { samples: 0 }),
      eye: new THREE.PerspectiveCamera(),
      // The mirror sits just above street level in the flooded bowl.
      level: groundAt(city, BOWL.x * UNIT, BOWL.z * UNIT) + 0.12,
    }),
    [city],
  );
  useEffect(() => {
    stormUniforms.uMirror.value = target.texture;
    return () => {
      stormUniforms.uMirror.value = null;
      target.dispose();
    };
  }, [target]);

  useFrame(({ scene, camera, size }) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const { width, height } = size;
    const split = comparing && beforeRef.current && afterRef.current;
    const upright = height > width;
    const paneWidth = split && !upright ? Math.floor(width / 2) : width;
    const paneHeight = split && upright ? Math.floor(height / 2) : height;
    camera.aspect = paneWidth / paneHeight;
    camera.updateProjectionMatrix();

    if (mirror) {
      reflect(camera, eye, level);
      const hidden: THREE.Object3D[] = [];
      scene.traverse((o) => {
        if (o.userData.noMirror && o.visible) {
          o.visible = false;
          hidden.push(o);
        }
      });
      gl.setRenderTarget(target);
      gl.clear();
      gl.render(scene, eye);
      gl.setRenderTarget(null);
      for (const o of hidden) o.visible = true;
    }

    if (!split) {
      if (afterRef.current) afterRef.current.visible = true;
      gl.setViewport(0, 0, width, height);
      gl.render(scene, camera);
      return;
    }
    gl.setScissorTest(true);
    const pane = (x: number, y: number, before: boolean) => {
      beforeRef.current!.visible = before;
      afterRef.current!.visible = !before;
      gl.setViewport(x, y, paneWidth, paneHeight);
      gl.setScissor(x, y, paneWidth, paneHeight);
      gl.render(scene, camera);
    };
    pane(0, 0, true);
    pane(width - paneWidth, height - paneHeight, false);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, width, height);
  }, 1);
  return null;
}

const forward = new THREE.Vector3();
const up = new THREE.Vector3();

/** Points `eye` at the mirror image of what `camera` sees across the plane y = level. */
function reflect(camera: THREE.PerspectiveCamera, eye: THREE.PerspectiveCamera, level: number) {
  camera.updateMatrixWorld();
  camera.getWorldDirection(forward);
  up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  eye.position.copy(camera.position);
  eye.position.y = 2 * level - eye.position.y;
  eye.up.set(up.x, -up.y, up.z).negate();
  eye.lookAt(eye.position.x + forward.x, eye.position.y - forward.y, eye.position.z + forward.z);
  eye.projectionMatrix.copy(camera.projectionMatrix);
  eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  eye.updateMatrixWorld();
  stormUniforms.uMirrorMatrix.value
    .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    .multiply(eye.projectionMatrix)
    .multiply(eye.matrixWorldInverse);
}
