export type Surface =
  | "road"
  | "commercial"
  | "residential"
  | "park"
  | "open"
  | "rail";

export type InterventionKind = "pavement" | "bioswale" | "tank" | "culvert" | "lifeline";

export interface GridSpec {
  /** Cells per side. */
  size: number;
  /** Cell edge length in metres. */
  cellMetres: number;
}

export interface Cell {
  x: number;
  z: number;
  surface: Surface;
  /** Ground elevation, metres above sea level. */
  terrainHeight: number;
  /** Estimated residents, spread by built floor area. */
  residents: number;
}

export interface DrainNode {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Max surface water the gullies can swallow, m³/s. */
  intakeCapacity: number;
  /** Chamber storage before the node surcharges, m³. */
  storageCapacity: number;
  isOutfall: boolean;
}

export interface PipeEdge {
  id: string;
  from: string;
  to: string;
  /** Design conveyance, m³/s. */
  maxCapacity: number;
}

/** One street-level link between two junctions. Flyovers are left out. */
export interface StreetEdge {
  a: number;
  b: number;
  length: number;
  points: [number, number][];
  kind: string;
  name: string;
  cells: number[];
}

export interface City {
  grid: GridSpec;
  cells: Cell[];
  nodes: DrainNode[];
  edges: PipeEdge[];
  /** Street junctions, metres from the ward centre. */
  corners: [number, number][];
  streets: StreetEdge[];
}

/** A capital work. `target` is a cell index, a node id or an edge id depending on `kind`. */
export interface Intervention {
  kind: InterventionKind;
  target: string;
  cost: number;
}

/** Node id -> blockage factor, 0 (clean) to 0.9 (choked). */
export type Blockages = Record<string, number>;

export interface NodeState {
  stored: number;
  /** 0..1+, outflow demand relative to effective pipe capacity. */
  load: number;
  /** Current overflow onto the street, m³/s. */
  surcharge: number;
}

export interface SimulationState {
  time: number;
  /** Water depth per cell, metres. */
  waterDepth: Float32Array;
  /** Magnitude of last-step surface transfer per cell, m. */
  surfaceFlow: Float32Array;
  /** Highest depth each cell has seen, metres. */
  peakDepth: Float32Array;
  nodes: NodeState[];
  /** Water held in each detention tank (by node index), m³. */
  tankStored: Float32Array;
  /** Water held in bioswale soil storage per cell, m³. */
  swaleStored: Float32Array;
  volumes: VolumeLedger;
  peakOverflow: number;
}

/** Cumulative m³, used for mass-balance checks. */
export interface VolumeLedger {
  runoff: number;
  infiltrated: number;
  discharged: number;
}

export interface Metrics {
  timeSeconds: number;
  /** Drain intake relative to Rational Method inflow, 0..100 %. */
  runoffCapacityPct: number;
  floodedAreaPct: number;
  floodedVolume: number;
  overflowLps: number;
  peakOverflowLps: number;
  rationalPeakQ: number;
  damage: number;
  /** Residents of cells with more than 15 cm of water. */
  peopleAffected: number;
}
