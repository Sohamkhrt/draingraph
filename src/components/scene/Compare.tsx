"use client";

import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { PerspectiveCamera, type Group } from "three";

/**
 * Takes over rendering while mounted: draws the same camera view twice, side
 * by side, with the do-nothing ward on the left and the player's on the right.
 */
export function CompareRenderer({
  beforeRef,
  afterRef,
}: {
  beforeRef: RefObject<Group | null>;
  afterRef: RefObject<Group | null>;
}) {
  useFrame(({ gl, scene, camera, size }) => {
    if (!beforeRef.current || !afterRef.current || !(camera instanceof PerspectiveCamera)) return;
    const { width, height } = size;
    const half = Math.floor(width / 2);
    camera.aspect = half / height;
    camera.updateProjectionMatrix();
    gl.setScissorTest(true);

    beforeRef.current.visible = true;
    afterRef.current.visible = false;
    gl.setViewport(0, 0, half, height);
    gl.setScissor(0, 0, half, height);
    gl.render(scene, camera);

    // Both sides share the same buildings, so the shadow map can be reused.
    gl.shadowMap.autoUpdate = false;
    beforeRef.current.visible = false;
    afterRef.current.visible = true;
    gl.setViewport(width - half, 0, half, height);
    gl.setScissor(width - half, 0, half, height);
    gl.render(scene, camera);

    gl.shadowMap.autoUpdate = true;
    gl.setScissorTest(false);
    gl.setViewport(0, 0, width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }, 1);
  return null;
}
