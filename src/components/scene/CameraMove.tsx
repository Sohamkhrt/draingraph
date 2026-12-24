"use client";

/** Glides the camera to a framed shot, then hands control straight back. */
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { OrbitControls } from "three-stdlib";

export type Shot = "street" | "route";
type Point = [number, number, number];

export const SHOTS: Record<Shot, { eye: Point; look: Point }> = {
  /** Low over Dr Ambedkar Road at Hindmata, where the water collects. */
  street: { eye: [2.5, 4.6, -7], look: [-4.5, 0.2, 5] },
  /** The whole trip, Hindmata in front and KEM Hospital behind. */
  route: { eye: [0, 16, -18], look: [-1, 0, 11] },
};
const SECONDS = 1.6;

export function CameraMove({ shot }: { shot: Shot | null }) {
  const controls = useThree((s) => s.controls) as OrbitControls | null;
  const camera = useThree((s) => s.camera);
  const move = useRef<{ t: number; eye: THREE.Vector3; look: THREE.Vector3 } | null>(null);

  useEffect(() => {
    if (!shot || !controls) return;
    move.current = { t: 0, eye: camera.position.clone(), look: controls.target.clone() };
    const stop = () => (move.current = null);
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [shot, controls, camera]);

  useFrame((_, delta) => {
    const m = move.current;
    if (!m || !shot || !controls) return;
    m.t = Math.min(1, m.t + Math.min(delta, 0.1) / SECONDS);
    const k = m.t * m.t * (3 - 2 * m.t);
    camera.position.lerpVectors(m.eye, new THREE.Vector3(...SHOTS[shot].eye), k);
    controls.target.lerpVectors(m.look, new THREE.Vector3(...SHOTS[shot].look), k);
    if (m.t === 1) move.current = null;
  });
  return null;
}

/** Reports once the first frames are on screen, after shaders have compiled. */
export function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
    if (frames.current === 4) onReady();
  });
  return null;
}
