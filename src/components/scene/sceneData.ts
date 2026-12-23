/** Real footprints, streets, flyovers and rail lines, in metres from the ward centre. */
import raw from "@/data/scene.json";

type Line = [number, number][];

export interface Road {
  /** Overture road class. */
  c: string;
  /** Width in metres. */
  w: number;
  p: Line;
  n: string;
}

export const scene = raw as unknown as {
  /** [height, x0, z0, x1, z1, ...] */
  buildings: number[][];
  roads: Road[];
  decks: { w: number; p: Line; n: string | null }[];
  rails: Line[];
  greens: Line[];
};

export const MAJOR = new Set(["trunk", "primary", "secondary", "tertiary"]);
