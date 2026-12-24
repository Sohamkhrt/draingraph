"use client";

/** Sky, rain, lightning and storm light. Everything scales with the rain actually falling. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Session } from "@/sim/session";
import { seededRandom } from "@/sim/ward";
import { stormUniforms, type ViewMode } from "./shared";

const HAZE = "#4a5661";
/** Horizon before the monsoon breaks. */
const CLEAR_HAZE = "#b9a58f";
const DROPS = 5200;
const warm = new THREE.Color("#ffd2a1");
const BOX = 46;
/** Lightning never comes faster than this, s. */
const MIN_GAP = 7;

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;
const skyFragment = /* glsl */ `
  uniform float uTime, uRain, uFlash, uClear;
  uniform vec3 uHaze;
  uniform vec3 uBolt;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.1 + 7.0; a *= 0.5; }
    return s;
  }
  void main() {
    vec3 d = normalize(vDir);
    float up = max(d.y, 0.0);
    vec2 plane = d.xz / (up + 0.18);
    float cloud = fbm(plane * 0.9 + uTime * 0.012 + fbm(plane * 1.7 - uTime * 0.008));
    vec3 colour = mix(vec3(0.045, 0.06, 0.085), vec3(0.27, 0.31, 0.36), smoothstep(0.25, 0.85, cloud));
    colour *= 1.0 - 0.3 * uRain;
    vec3 evening = mix(vec3(0.16, 0.24, 0.42), vec3(0.62, 0.5, 0.45), smoothstep(0.55, 0.9, cloud));
    colour = mix(colour, evening, uClear);
    colour = mix(uHaze, colour, smoothstep(0.0, 0.16, d.y));
    float near = pow(max(dot(d, uBolt), 0.0), 5.0);
    colour += vec3(0.62, 0.7, 1.0) * uFlash * (0.16 + 0.9 * near) * (0.4 + cloud);
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const rainVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime, uRain;
  uniform vec3 uCentre;
  varying float vFade;
  void main() {
    float box = ${BOX.toFixed(1)};
    float speed = 34.0 + aSeed.w * 14.0;
    vec3 p = aSeed.xyz * box;
    p.y -= uTime * speed;
    p.x += uTime * 5.0;
    p = mod(p - uCentre, box) - box * 0.5 + uCentre;
    vec3 slant = normalize(vec3(-0.15, 1.0, 0.0));
    p += slant * position.y * (1.1 + aSeed.w * 0.8);
    vec4 view = viewMatrix * vec4(p, 1.0);
    vFade = step(aSeed.w, uRain * 1.1) * smoothstep(1.0, 5.0, -view.z) * (1.0 - smoothstep(18.0, 30.0, -view.z));
    gl_Position = projectionMatrix * view;
  }
`;
const rainFragment = /* glsl */ `
  uniform float uFlash;
  varying float vFade;
  void main() {
    if (vFade < 0.01) discard;
    gl_FragColor = vec4(vec3(0.7, 0.8, 0.92) * (1.0 + uFlash), vFade * 0.2);
  }
`;

function boltGeometry(seed: number): { geometry: THREE.BufferGeometry; direction: THREE.Vector3 } {
  const rand = seededRandom(seed);
  const angle = Math.PI / 2 + (rand() - 0.5) * 2.2;
  const far = new THREE.Vector3(Math.cos(angle) * 95, 0, Math.sin(angle) * 95);
  const points: number[] = [];
  const branch = (from: THREE.Vector3, steps: number, spread: number, main: boolean) => {
    let at = from.clone();
    for (let i = 0; i < steps && at.y > 0; i++) {
      const next = at.clone().add(
        new THREE.Vector3((rand() - 0.5) * spread, -2.2 - rand() * 2, (rand() - 0.5) * spread),
      );
      points.push(...at.toArray(), ...next.toArray());
      if (main && rand() < 0.22) branch(next, 5, spread * 1.6, false);
      at = next;
    }
  };
  branch(far.clone().setY(48), 22, 4.2, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  return { geometry, direction: far.setY(26).normalize() };
}

export function Storm({ session, view }: { session: Session; view: ViewMode }) {
  const scene = useThree((s) => s.scene);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const haze = useMemo(() => ({ wet: new THREE.Color(HAZE), dry: new THREE.Color(CLEAR_HAZE) }), []);
  const gl = useThree((s) => s.gl);
  const frames = useRef(0);
  const strike = useRef<THREE.DirectionalLight>(null);
  const bolt = useRef<THREE.LineSegments>(null);
  const next = useRef({ at: 3, seed: 5, calm: false });
  const plain = view !== "standard";

  useEffect(() => {
    next.current.calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  useEffect(() => {
    scene.fog = new THREE.Fog(plain ? "#1b2430" : HAZE, plain ? 90 : 45, plain ? 220 : 160);
    return () => {
      scene.fog = null;
    };
  }, [scene, plain]);

  const sky = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        uniforms: {
          ...stormUniforms,
          uHaze: { value: new THREE.Color(HAZE) },
          uClear: { value: 1 },
          uBolt: { value: new THREE.Vector3(0, 0.3, -1) },
        },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  );
  const rain = useMemo(() => {
    const rand = seededRandom(944);
    const seeds = new Float32Array(DROPS * 8);
    const position = new Float32Array(DROPS * 6);
    for (let i = 0; i < DROPS; i++) {
      const s = [rand(), rand(), rand(), rand()];
      seeds.set([...s, ...s], i * 8);
      position[i * 6 + 4] = 1;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
    const material = new THREE.ShaderMaterial({
      vertexShader: rainVertex,
      fragmentShader: rainFragment,
      uniforms: { ...stormUniforms, uCentre: { value: new THREE.Vector3() } },
      transparent: true,
      depthWrite: false,
    });
    return { geometry, material };
  }, []);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const u = stormUniforms;
    u.uTime.value = t;
    const target = Math.min(1, session.rainNow / 110);
    u.uRain.value += (target - u.uRain.value) * 0.04;
    const clear = plain ? 0 : Math.max(0, 1 - u.uRain.value * 4);
    sky.uniforms.uClear.value = clear;
    sky.uniforms.uHaze.value.copy(haze.wet).lerp(haze.dry, clear);
    if (scene.fog instanceof THREE.Fog && !plain) scene.fog.color.copy(sky.uniforms.uHaze.value);
    if (sun.current) {
      sun.current.intensity = plain ? 1.2 : 1.1 + 1.6 * clear;
      sun.current.color.set("#b9cde4").lerp(warm, clear);
    }
    // Buildings don't move, so shadows are drawn once after the scene settles.
    if (++frames.current === 3) gl.shadowMap.needsUpdate = true;
    rain.material.uniforms.uCentre.value.copy(camera.position);

    // One soft double flicker per strike, spaced well apart.
    const n = next.current;
    const since = t - n.at;
    let flash = 0;
    if (since > 0 && since < 0.9) {
      flash = Math.exp(-since * 9) + 0.55 * Math.exp(-Math.abs(since - 0.22) * 14);
      if (n.calm) flash = 0;
    } else if (since >= 0.9) {
      n.seed++;
      n.at = t + MIN_GAP + ((n.seed * 7919) % 9);
      const { geometry, direction } = boltGeometry(n.seed);
      bolt.current?.geometry.dispose();
      if (bolt.current) bolt.current.geometry = geometry;
      sky.uniforms.uBolt.value.copy(direction);
      strike.current?.position.copy(direction).multiplyScalar(80);
    }
    flash *= u.uRain.value > 0.3 && !plain ? 1 : 0;
    u.uFlash.value = flash;
    if (bolt.current) bolt.current.visible = flash > 0.25;
    if (hemi.current) hemi.current.intensity = plain ? 2.4 : 2.4 - 0.7 * u.uRain.value + 0.3 * clear + flash * 0.8;
    if (strike.current) strike.current.intensity = flash * 3.2;
  });

  return (
    <group>
      <hemisphereLight ref={hemi} args={["#a9bdd2", "#4a4238", 1.4]} />
      <directionalLight
        ref={sun}
        position={[-30, 36, -18]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-46}
        shadow-camera-right={46}
        shadow-camera-top={46}
        shadow-camera-bottom={-46}
        shadow-camera-far={120}
      />
      <directionalLight ref={strike} position={[0, 60, -60]} intensity={0} color="#cfdcff" />
      {plain ? (
        <color attach="background" args={["#1b2430"]} />
      ) : (
        <mesh material={sky} renderOrder={-10} frustumCulled={false} raycast={() => null}>
          <sphereGeometry args={[100, 32, 20]} />
        </mesh>
      )}
      <lineSegments ref={bolt} visible={false} frustumCulled={false} raycast={() => null}>
        <bufferGeometry />
        <lineBasicMaterial color="#e6ecff" fog={false} />
      </lineSegments>
      {!plain && (
        <lineSegments
          geometry={rain.geometry}
          material={rain.material}
          frustumCulled={false}
          renderOrder={20}
          raycast={() => null}
          userData={{ noMirror: true }}
        />
      )}
    </group>
  );
}
