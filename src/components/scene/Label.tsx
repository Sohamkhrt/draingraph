"use client";

/** A paper tag that faces the camera. */
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { labelTexture } from "./shared";

export function Label({
  text,
  position,
  size = 0.03,
}: {
  text: string;
  position: [number, number, number];
  /** Height as a share of the view, whatever the distance. */
  size?: number;
}) {
  const { texture, aspect } = useMemo(() => labelTexture(text), [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  // Grow on short views, such as a phone's, so it stays readable.
  const tall = size * Math.max(1, 720 / useThree((state) => state.size.height));
  return (
    <sprite
      position={position}
      scale={[tall * aspect, tall, 1]}
      renderOrder={30}
      raycast={() => null}
      userData={{ noMirror: true }}
    >
      <spriteMaterial map={texture} depthTest={false} transparent fog={false} sizeAttenuation={false} />
    </sprite>
  );
}
