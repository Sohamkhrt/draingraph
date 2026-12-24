"use client";

/** The map canvas, with a real button over every place the player can tap. */
import { useEffect, useRef, useState } from "react";
import { sitesFor } from "@/sim/game";
import { INTERVENTION_INFO } from "@/sim/interventions";
import type { Layer, Session } from "@/sim/session";
import type { Intervention, InterventionKind } from "@/sim/types";
import { COLOURS, drawCity, drawClog, drawFullPipe, drawLabels, drawRain, drawWater, drawWork, fit, siteAt, type View } from "./draw";

/** Names for screen readers and the hover tooltip. */
function siteName(session: Session, target: string): string {
  const node = (id: string) => session.city.nodes.find((n) => n.id === id)!.name;
  if (target.includes("-")) return target.split("-").map(node).join(" to ");
  if (target.startsWith("M")) return node(target);
  const { x, z } = session.city.cells[Number(target)];
  const near = [...session.city.nodes].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  return `near ${near.name}`;
}

export function PaperMap({
  session,
  layer,
  tool,
  works,
  clogged,
  onSite,
  onClear,
}: {
  session: Session;
  layer: Layer;
  /** The tool whose sites are offered, or null outside building. */
  tool: InterventionKind | null;
  works: Intervention[];
  clogged: string[];
  onSite: (target: string) => void;
  onClear: (nodeId: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setView(fit(width, height));
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!view) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const sheet = (opaque: boolean) => {
      const el = document.createElement("canvas");
      el.width = view.width * ratio;
      el.height = view.height * ratio;
      const c = el.getContext("2d", { alpha: !opaque })!;
      c.scale(ratio, ratio);
      return [el, c] as const;
    };
    const [city, cityPen] = sheet(true);
    drawCity(cityPen, view);
    const [labels, labelPen] = sheet(false);
    const wash = document.createElement("canvas");
    wash.width = wash.height = session.city.grid.size;

    const screen = canvas.current!;
    screen.width = view.width * ratio;
    screen.height = view.height * ratio;
    const c = screen.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last = 0;
    let lettered = false;
    let alive = true;
    void document.fonts.load('20px "Patrick Hand"').then(() => {
      if (!alive) return;
      drawLabels(labelPen, view);
      lettered = true;
    });

    const paint = (now: number) => {
      frame = requestAnimationFrame(paint);
      if (now - last < 50) return;
      last = now;
      const time = still ? 0 : now / 1000;
      const run = session.layer(layer);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(city, 0, 0);
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawWater(c, view, wash, run.state.waterDepth);
      for (const work of run.works) drawWork(c, view, session.city, work);
      for (const id of session.fullPipes(layer)) drawFullPipe(c, view, session.city, id);
      if (lettered) c.drawImage(labels, 0, 0, view.width, view.height);
      for (const [id, choke] of Object.entries(run.blockages)) {
        if (choke > 0) drawClog(c, view, session.city, id, time);
      }
      if (session.rainNow > 0) drawRain(c, view, session.rainNow / 95, time);
    };
    frame = requestAnimationFrame(paint);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [view, session, layer]);

  const button = (target: string, label: string, onClick: () => void, className: string, colour: string) => {
    const [x, y] = siteAt(view!, session.city, target);
    return (
      <button
        key={target}
        aria-label={label}
        title={label}
        onClick={onClick}
        className={className}
        style={{ left: x, top: y, color: colour }}
      >
        <span aria-hidden />
      </button>
    );
  };

  return (
    <div ref={box} className="relative min-h-0 min-w-0 flex-1">
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-label="Hand-drawn map of Hindmata" role="img" />
      {view &&
        tool &&
        sitesFor(tool).map((target) => {
          const built = works.some((w) => w.kind === tool && w.target === target);
          const what = INTERVENTION_INFO[tool].label.toLowerCase();
          return button(
            target,
            `${built ? "Remove" : "Add"} ${what} ${siteName(session, target)}`,
            () => onSite(target),
            built ? "site built" : "site",
            COLOURS[tool],
          );
        })}
      {view &&
        clogged.map((id) =>
          button(id, `Clear the clogged drain at ${siteName(session, id)}`, () => onClear(id), "clog", COLOURS.alert),
        )}
    </div>
  );
}
