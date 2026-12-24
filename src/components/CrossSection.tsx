"use client";

/**
 * A slice down Dr Ambedkar Road from Dadar Market to Parel Village. Ground levels and water
 * depths come from the simulation; pipe and tank depths are drawn for clarity, not surveyed.
 */
import type { Layer, Session } from "@/sim/session";
import { TANK_M3 } from "@/sim/concept";
import { cellIndex } from "@/sim/ward";

const ROUTE = ["M03", "M04", "M05", "M06", "M07", "M08"];
const SHORT: Record<string, string> = {
  M03: "Dadar Mkt",
  M04: "Hindmata",
  M05: "Flyover",
  M06: "St Xavier’s",
  M07: "Parel TT",
  M08: "Parel Vill.",
};
const W = 640;
const H = 230;
/** Pixels per metre of height; the slice is far longer than it is tall. */
const UP = 16;

export function CrossSection({ session, layer }: { session: Session; layer: Layer }) {
  const { city } = session;
  const run = session.layer(layer);
  const nodes = ROUTE.map((id) => city.nodes.find((n) => n.id === id)!);
  const points: { cell: number; along: number; node?: string }[] = [];
  let along = 0;
  nodes.forEach((a, i) => {
    const b = nodes[i + 1];
    if (!b) {
      points.push({ cell: cellIndex(a.x, a.z), along, node: a.id });
      return;
    }
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(length);
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const x = Math.round(a.x + (b.x - a.x) * t);
      const z = Math.round(a.z + (b.z - a.z) * t);
      points.push({ cell: cellIndex(x, z), along: along + length * t, node: k ? undefined : a.id });
    }
    along += length;
  });

  const heights = points.map((p) => city.cells[p.cell].terrainHeight);
  const low = Math.min(...heights);
  const x = (d: number) => 30 + (d / along) * (W - 60);
  const y = (metres: number) => 122 - (metres - low) * UP;
  const ground = points.map((p, i) => `${x(p.along)},${y(heights[i])}`);
  const water = points.map((p, i) => `${x(p.along)},${y(heights[i] + run.state.waterDepth[p.cell])}`);
  const full = new Set(session.fullPipes(layer));
  const at = (id: string) => {
    const i = points.findIndex((p) => p.node === id);
    return { x: x(points[i].along), y: y(heights[i]) };
  };
  const index = new Map(city.nodes.map((n, i) => [n.id, i]));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="section" role="img" aria-label="Cross-section of the road and its drains">
      <polygon points={`${x(0)},${H} ${ground.join(" ")} ${x(along)},${H}`} fill="#e8dcc0" />
      <polygon points={`${water.join(" ")} ${[...ground].reverse().join(" ")}`} fill="#3b82c4" opacity="0.85" />
      <polyline points={ground.join(" ")} fill="none" stroke="#22303f" strokeWidth="3" />
      {layer === "new" && (
        <>
          <polyline
            points={points.map((p, i) => `${x(p.along)},${y(heights[i]) + 8}`).join(" ")}
            fill="none"
            stroke="#2f8a4c"
            strokeWidth="11"
            strokeDasharray="5 2"
          />
          <text x={W - 30} y={y(heights[heights.length - 1]) + 26} textAnchor="end" fill="#1d6b36">
            sponge layer
          </text>
        </>
      )}
      {nodes.map((node, i) => {
        const here = at(node.id);
        const next = nodes[i + 1] && at(nodes[i + 1].id);
        const tank = layer !== "old" ? TANK_M3[node.id] : undefined;
        const fill = tank ? Math.min(1, run.state.tankStored[index.get(node.id)!] / tank) : 0;
        return (
          <g key={node.id}>
            {next && (
              <line
                x1={here.x}
                y1={here.y + 42}
                x2={next.x}
                y2={next.y + 42}
                stroke={full.has(`${node.id}-${nodes[i + 1].id}`) ? "#c8362f" : "#6b7280"}
                strokeWidth="9"
                strokeLinecap="round"
              />
            )}
            <line x1={here.x} y1={here.y} x2={here.x} y2={here.y + 42} stroke="#22303f" strokeWidth="3" />
            {tank && (
              <>
                <rect x={here.x - 26} y={here.y + 56} width="52" height="30" fill="#f1ecfb" stroke="#6d4fa8" strokeWidth="2.5" />
                <rect x={here.x - 25} y={here.y + 85 - 28 * fill} width="50" height={28 * fill} fill="#3b82c4" />
                <line x1={here.x} y1={here.y + 42} x2={here.x} y2={here.y + 56} stroke="#6d4fa8" strokeWidth="3" />
                <text x={here.x} y={here.y + 101} textAnchor="middle" fill="#4c2f91">
                  tank
                </text>
              </>
            )}
            <text x={here.x} y={16} textAnchor="middle">
              {SHORT[node.id]}
            </text>
            <line x1={here.x} y1={22} x2={here.x} y2={here.y - 4} stroke="#22303f" strokeDasharray="2 5" opacity="0.4" />
          </g>
        );
      })}
      <text x="30" y={H - 6} opacity="0.7">
        Red pipe = full. Heights stretched; pipe depth is illustrative.
      </text>
    </svg>
  );
}
