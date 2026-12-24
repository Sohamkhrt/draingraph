"use client";

import { Building2, Layers, LocateFixed, Network } from "lucide-react";
import type { ViewMode } from "../scene/shared";

const VIEWS: { id: ViewMode; label: string; icon: typeof Layers }[] = [
  { id: "standard", label: "Standard 3D", icon: Building2 },
  { id: "network", label: "Pipe Network", icon: Network },
  { id: "zoning", label: "Runoff Heatmap", icon: Layers },
];

export function ViewSwitcher({
  view,
  onView,
  onHome,
}: {
  view: ViewMode;
  onView: (view: ViewMode) => void;
  onHome: () => void;
}) {
  return (
    <nav className="glass pointer-events-auto flex flex-col gap-1 p-1" aria-label="Map view">
      {VIEWS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={`icon-btn ${view === id ? "bg-cyan-500/30 text-white ring-1 ring-cyan-400" : ""}`}
          aria-pressed={view === id}
          aria-label={label}
          title={label}
          onClick={() => onView(id)}
        >
          <Icon size={18} />
        </button>
      ))}
      <span className="mx-1 h-px bg-white/15" />
      <button className="icon-btn" aria-label="Reset camera" title="Reset camera" onClick={onHome}>
        <LocateFixed size={18} />
      </button>
    </nav>
  );
}
