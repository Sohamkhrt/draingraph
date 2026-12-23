"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GRID_SIZE } from "@/sim/cityGenerator";
import type { Layer, Session } from "@/sim/session";
import { cellCorners, cornerCells, HALF, WATER_SCALE, Y_SCALE, type ViewMode } from "./shared";

const vertexShader = /* glsl */ `
  attribute float aDepth;
  attribute float aRoad;
  attribute float aCell;
  varying float vCell;
  varying float vDepth;
  varying float vRoad;
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vDepth = aDepth;
    vRoad = aRoad;
    vCell = aCell;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uZoning;
  uniform float uFade;
  varying float vDepth;
  varying float vRoad;
  varying float vCell;
  varying vec3 vWorld;
  #include <fog_pars_fragment>
  void main() {
    if (vDepth < 0.008) discard;
    vec3 n = normalize(vec3(
      0.16 * sin(vWorld.x * 2.3 + uTime * 1.7) + 0.09 * sin(vWorld.z * 4.1 - uTime * 2.3),
      1.0,
      0.16 * cos(vWorld.z * 2.7 + uTime * 1.4) + 0.09 * cos(vWorld.x * 3.7 + uTime * 2.0)));
    vec3 toEye = normalize(cameraPosition - vWorld);
    float fresnel = pow(1.0 - max(dot(toEye, n), 0.0), 3.0);
    vec3 sun = normalize(vec3(0.5, 0.8, 0.3));
    float glint = pow(max(dot(reflect(-sun, n), toEye), 0.0), 60.0);
    float deep = smoothstep(0.04, 0.6, vDepth);
    vec3 colour = mix(vec3(0.42, 0.80, 0.98), vec3(0.05, 0.27, 0.34), deep);
    colour = mix(colour, vec3(0.85, 0.94, 1.0), fresnel * 0.6) + glint * 0.7;
    // Warnings use the cell's own depth, matching the HUD flood metric.
    float warn = vRoad * step(0.15, vCell);
    colour = mix(colour, vec3(1.0, 0.22, 0.18), warn * (0.5 + 0.25 * sin(uTime * 4.0)));
    float alpha = smoothstep(0.008, 0.045, vDepth) * mix(0.62, 0.9, deep);
    float flood = uZoning * step(0.15, vCell);
    colour = mix(colour, vec3(0.93, 0.15, 0.15), flood);
    alpha = max(alpha, flood * 0.95);
    gl_FragColor = vec4(colour, alpha * uFade);
    #include <fog_fragment>
  }
`;

/** Dynamic water surface rebuilt from cell depths every frame. */
export function Water({
  session,
  view,
  layer,
}: {
  session: Session;
  view: ViewMode;
  layer: Layer;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.ShaderMaterial>(null);

  const data = useMemo(() => {
    const { cells } = session.city;
    const corners = cornerCells().map((ids) =>
      ids.filter((i) => cells[i].surface !== "river"),
    );
    const ground = cornerCells().map(
      (ids) => (ids.reduce((s, i) => s + cells[i].terrainHeight, 0) / ids.length) * Y_SCALE,
    );
    const cornerOfVertex = new Uint32Array(cells.length * 6);
    const positions = new Float32Array(cells.length * 18);
    const road = new Float32Array(cells.length * 6);
    cells.forEach((cell, i) => {
      // River cells stay empty here; the channel has its own static surface.
      if (cell.surface === "river") return;
      cellCorners(cell.x, cell.z).forEach(([cx, cz, id], v) => {
        cornerOfVertex[i * 6 + v] = id;
        road[i * 6 + v] = cell.surface === "road" ? 1 : 0;
        positions[i * 18 + v * 3] = cx - HALF - 0.5;
        positions[i * 18 + v * 3 + 2] = cz - HALF - 0.5;
      });
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aRoad", new THREE.BufferAttribute(road, 1));
    geometry.setAttribute("aCell", new THREE.BufferAttribute(new Float32Array(cells.length * 6), 1));
    geometry.setAttribute("aDepth", new THREE.BufferAttribute(new Float32Array(cells.length * 6), 1));
    return {
      geometry,
      corners,
      ground,
      cornerOfVertex,
    };
  }, [session]);

  const cornerDepthRef = useRef(new Float32Array((GRID_SIZE + 1) ** 2));

  useEffect(() => () => data.geometry.dispose(), [data]);

  const uniforms = useMemo(
    () =>
      THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uTime: { value: 0 }, uZoning: { value: 0 }, uFade: { value: 1 } },
      ]),
    [],
  );

  useFrame(({ clock }) => {
    if (!mesh.current || !material.current) return;
    const depth = session.layer(layer).state.waterDepth;
    const { corners, ground, cornerOfVertex } = data;
    const cornerDepth = cornerDepthRef.current;
    for (let c = 0; c < corners.length; c++) {
      let sum = 0;
      for (const i of corners[c]) sum += depth[i];
      cornerDepth[c] = corners[c].length ? sum / corners[c].length : 0;
    }
    const position = mesh.current.geometry.attributes.position as THREE.BufferAttribute;
    const aDepth = mesh.current.geometry.attributes.aDepth as THREE.BufferAttribute;
    const aCell = mesh.current.geometry.attributes.aCell as THREE.BufferAttribute;
    for (let v = 0; v < cornerOfVertex.length; v++) {
      aCell.array[v] = depth[(v / 6) | 0];
      const id = cornerOfVertex[v];
      const d = cornerDepth[id];
      aDepth.array[v] = d;
      position.array[v * 3 + 1] = ground[id] + d * WATER_SCALE + 0.025;
    }
    position.needsUpdate = true;
    aDepth.needsUpdate = true;
    aCell.needsUpdate = true;
    const u = material.current.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uZoning.value = view === "zoning" ? 1 : 0;
    u.uFade.value = view === "network" ? 0.45 : 1;
  });

  return (
    <mesh ref={mesh} geometry={data.geometry} frustumCulled={false} renderOrder={1}>
      <shaderMaterial
        ref={material}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        fog
      />
    </mesh>
  );
}
