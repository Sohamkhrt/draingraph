"use client";

/** Glides the camera to a framed shot, then hands control straight back. */
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { OrbitControls } from "three-stdlib";

export type Shot = "overview";
type Point = [number, number, number];

/** Looking down Dr Ambedkar Road: every build site in view, Hindmata in front. */
export const SHOTS: Record<Shot, { eye: Point; look: Point }> = {
  overview: { eye: [-2, 36, -30], look: [-3, 0, 5] },
};
const SECONDS = 1.6;

/** A new `trigger` value sends the camera to the shot again. */
export function CameraMove({ shot, trigger }: { shot: Shot; trigger: number }) {
  const controls = useThree((s) => s.controls) as OrbitControls | null;
  const camera = useThree((s) => s.camera);
  const move = useRef<{ t: number; eye: THREE.Vector3; look: THREE.Vector3 } | null>(null);

  useEffect(() => {
    if (!trigger || !controls) return;
    move.current = { t: 0, eye: camera.position.clone(), look: controls.target.clone() };
    const stop = () => (move.current = null);
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [shot, trigger, controls, camera]);

  useFrame((_, delta) => {
    const m = move.current;
    if (!m || !controls) return;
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
