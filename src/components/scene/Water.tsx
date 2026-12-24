"use client";

/** Flood surface: real simulated depth, smoothed, with the city mirrored in it. */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GRID_SIZE } from "@/sim/ward";
import type { Layer, Session } from "@/sim/session";
import { cornerHeights, SPAN, stormUniforms, Y_SCALE, type ViewMode } from "./shared";

/** Vertices per cell edge: keeps the shoreline smooth. */
const FINE = 2;

const smoothDepth = /* glsl */ `
  uniform sampler2D uDepth;
  float cell(ivec2 c) { return texelFetch(uDepth, clamp(c, ivec2(0), ivec2(${GRID_SIZE - 1})), 0).r; }
  // Quadratic B-spline, so 20 m cells never show as squares.
  float depthAt(vec2 g) {
    ivec2 c = ivec2(floor(g));
    vec2 f = fract(g) - 0.5;
    vec3 wx = vec3(0.5 * (0.5 - f.x) * (0.5 - f.x), 0.75 - f.x * f.x, 0.5 * (0.5 + f.x) * (0.5 + f.x));
    vec3 wz = vec3(0.5 * (0.5 - f.y) * (0.5 - f.y), 0.75 - f.y * f.y, 0.5 * (0.5 + f.y) * (0.5 + f.y));
    float s = 0.0;
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) s += wx[i] * wz[j] * cell(c + ivec2(i - 1, j - 1));
    return s;
  }
`;

const vertexShader = /* glsl */ `
  uniform mat4 uMirrorMatrix;
  varying vec2 vGrid;
  varying vec3 vWorld;
  varying vec4 vMirror;
  ${smoothDepth}
  #include <fog_pars_vertex>
  void main() {
    vGrid = position.xz + ${(SPAN / 2).toFixed(1)};
    vec3 p = position;
    p.y += depthAt(vGrid) * ${Y_SCALE.toFixed(4)} + 0.012;
    vWorld = p;
    vMirror = uMirrorMatrix * vec4(p, 1.0);
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime, uRain, uFlash, uMode;
  uniform sampler2D uMirror;
  varying vec2 vGrid;
  varying vec3 vWorld;
  varying vec4 vMirror;
  ${smoothDepth}
  #include <fog_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // Expanding rings where drops land.
  vec2 drops(vec2 p, float t) {
    vec2 i = floor(p), f = fract(p) - 0.5;
    float h = hash(i);
    float age = fract(t * 1.4 + h);
    float r = length(f - (vec2(hash(i + 3.1), hash(i + 7.7)) - 0.5) * 0.5);
    float ring = exp(-pow((r - age * 0.45) * 26.0, 2.0)) * (1.0 - age) * step(hash(i + 1.7), uRain);
    return ring * normalize(f + 1e-4);
  }
  void main() {
    float depth = depthAt(vGrid);
    // A wet film is drawn by the road itself; the flood starts at about 5 cm.
    float edge = smoothstep(0.04, 0.12, depth);
    if (edge < 0.01) discard;
    if (uMode > 0.5) {
      vec3 flat_ = mix(vec3(0.25, 0.65, 1.0), vec3(0.95, 0.2, 0.2), smoothstep(0.15, 0.6, depth));
      gl_FragColor = vec4(flat_, edge * 0.6);
      return;
    }
    vec2 p = vWorld.xz;
    vec2 swell = vec2(
      sin(p.x * 3.1 + uTime * 1.3) + 0.6 * sin(p.y * 5.3 - uTime * 1.9 + p.x),
      cos(p.y * 3.4 + uTime * 1.1) + 0.6 * cos(p.x * 4.7 + uTime * 1.7 - p.y));
    // Rings fade out once they are too small to resolve.
    float close = 1.0 - smoothstep(9.0, 26.0, distance(cameraPosition, vWorld));
    vec2 ripple = close * (drops(p * 5.0, uTime) + drops(p * 8.0 + 17.0, uTime * 1.2));
    vec2 slope = swell * 0.012 + ripple * 0.09;
    vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
    vec3 toEye = normalize(cameraPosition - vWorld);
    float fresnel = 0.1 + 0.9 * pow(1.0 - max(dot(toEye, n), 0.0), 3.0);
    vec3 mirror = texture2D(uMirror, vMirror.xy / vMirror.w + slope * 0.35).rgb;
    // Flood water is painted blue so it reads at a glance: paler where thin, darker where deep.
    vec3 body = mix(vec3(0.16, 0.5, 0.85), vec3(0.03, 0.14, 0.55), smoothstep(0.1, 0.9, depth));
    vec3 colour = mix(body, mirror * 1.25, clamp(fresnel * 0.5, 0.0, 0.4));
    float foam = smoothstep(0.03, 0.1, depth) * (1.0 - smoothstep(0.1, 0.2, depth));
    colour += vec3(0.28, 0.3, 0.3) * foam * 0.12;
    colour += vec3(0.5, 0.58, 0.66) * length(ripple) * 0.12;
    colour += vec3(0.5, 0.58, 0.8) * uFlash * 0.18;
    gl_FragColor = vec4(colour, edge * mix(0.8, 0.97, smoothstep(0.1, 0.4, depth)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function Water({ session, view, layer }: { session: Session; view: ViewMode; layer: Layer }) {
  const geometry = useMemo(() => {
    const n = GRID_SIZE * FINE;
    const g = new THREE.PlaneGeometry(SPAN, SPAN, n, n);
    g.rotateX(-Math.PI / 2);
    const heights = cornerHeights(session.city);
    const row = GRID_SIZE + 1;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // Same interpolation as the ground, so water never pokes through a slope.
      const u = (i % (n + 1)) / FINE;
      const v = Math.floor(i / (n + 1)) / FINE;
      const x0 = Math.floor(u);
      const z0 = Math.floor(v);
      const x1 = Math.ceil(u);
      const z1 = Math.ceil(v);
      p.setY(
        i,
        (heights[z0 * row + x0] + heights[z0 * row + x1] + heights[z1 * row + x0] + heights[z1 * row + x1]) / 4,
      );
    }
    return g;
  }, [session]);

  const { material, texture } = useMemo(() => {
    const texture = new THREE.DataTexture(
      new Float32Array(GRID_SIZE * GRID_SIZE),
      GRID_SIZE,
      GRID_SIZE,
      THREE.RedFormat,
      THREE.FloatType,
    );
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...stormUniforms,
        uDepth: { value: texture },
        uMode: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    return { material, texture };
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
    [geometry, material, texture],
  );

  useFrame(() => {
    texture.image.data!.set(session.layer(layer).state.waterDepth);
    texture.needsUpdate = true;
    material.uniforms.uMode.value = view === "standard" ? 0 : 1;
  });

  return (
    <mesh
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={1}
      raycast={() => null}
      userData={{ noMirror: true }}
    />
  );
}
