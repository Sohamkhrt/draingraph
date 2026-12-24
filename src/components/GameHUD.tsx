"use client";

import { useState } from "react";
import {
  Ambulance,
  Box,
  Building2,
  ChevronsDown,
  Columns2,
  Container,
  Grid2x2,
  Hammer,
  Layers,
  Lightbulb,
  Network,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  Shovel,
  SlidersHorizontal,
  Siren,
  Sprout,
  Trash2,
  Truck,
  Wand2,
  X,
} from "lucide-react";
import { INTERVENTION_INFO } from "@/sim/interventions";
import { MAX_BLOCKAGE } from "@/sim/hydrology";
import type { DispatchPlan } from "@/sim/optimizer";
import type { BudgetPlan } from "@/sim/recommender";
import type { Snapshot, Storm } from "@/sim/session";
import type { InterventionKind } from "@/sim/types";
import { BudgetCard } from "./hud/BudgetCard";
import { CompareCard, CompareLabels } from "./hud/ComparePanel";
import { DemoCard } from "./hud/DemoCards";
import { IntroOverlay } from "./hud/IntroOverlay";
import { InfoPanel } from "./hud/InfoPanel";
import { litres, rupees } from "./hud/format";
import { ProgressBar } from "./hud/ProgressBar";
import { SourcesCard } from "./hud/SourcesCard";
import type { ViewMode } from "./scene/shared";
import type { IntroView } from "./useIntro";
import type { DemoView } from "./useGuidedDemo";

export type GameMode = "plan" | "operate";

export interface SelectedDrain {
  id: string;
  name: string;
  blockage: number;
}

export interface HudProps {
  data: Snapshot;
  mode: GameMode;
  view: ViewMode;
  tool: InterventionKind;
  /** Slider value, mm/hr. */
  rain: number;
  storm: Storm;
  playing: boolean;
  speed: number;
  hint: string;
  notice: string | null;
  selected: SelectedDrain | null;
  plan: DispatchPlan | null;
  /** 0..1 while the optimizer is running, otherwise null. */
  progress: number | null;
  budgetPlan: BudgetPlan | null;
  /** 0..1 while the budget planner is running, otherwise null. */
  budgetProgress: number | null;
  comparing: boolean;
  demo: DemoView | null;
  /** The opening story, which hides everything else. */
  intro: IntroView | null;
  onMode: (mode: GameMode) => void;
  onView: (view: ViewMode) => void;
  onTool: (tool: InterventionKind) => void;
  onRain: (rain: number) => void;
  /** Replays the recorded storm of 26 July 2005. */
  onStorm: () => void;
  onPlaying: (playing: boolean) => void;
  onReset: () => void;
  onSpeed: (speed: number) => void;
  onClearWorks: () => void;
  onBlockage: (nodeId: string, value: number) => void;
  onCloseSelected: () => void;
  onRandomSilt: () => void;
  onClearSilt: () => void;
  onOptimize: () => void;
  onDispatch: () => void;
  onClosePlan: () => void;
  onSuggest: () => void;
  onBuildPlan: () => void;
  onCloseBudget: () => void;
  onComparing: (comparing: boolean) => void;
  onDemo: () => void;
  onExplore: () => void;
  onReplayIntro: () => void;
}

const VIEWS: { id: ViewMode; label: string; icon: typeof Box }[] = [
  { id: "standard", label: "Standard 3D", icon: Building2 },
  { id: "network", label: "Drainage Network", icon: Network },
  { id: "zoning", label: "Zoning / Runoff", icon: Layers },
];

const TOOLS: { id: InterventionKind; icon: typeof Box }[] = [
  { id: "pavement", icon: Grid2x2 },
  { id: "bioswale", icon: Sprout },
  { id: "tank", icon: Container },
  { id: "culvert", icon: Box },
  { id: "lifeline", icon: Ambulance },
];

const PRESETS = [
  { label: "Monsoon", rain: 50 },
  { label: "Heavy hour", rain: 100 },
];

function DockButton({
  active,
  icon: Icon,
  label,
  sub,
  onClick,
}: {
  active?: boolean;
  icon: typeof Box;
  label: string;
  sub?: string;
  onClick: () => void;
}) {
  return (
    <button className={`dock-btn ${active ? "dock-btn-on" : ""}`} onClick={onClick} title={label}>
      <Icon size={20} />
      <span className="text-[10px] leading-tight">{label}</span>
      {sub && <span className="text-[9px] leading-none text-amber-300">{sub}</span>}
    </button>
  );
}

export default function GameHUD(props: HudProps) {
  const { data, mode, view, tool, rain, playing, speed, hint, notice, selected, plan, progress } =
    props;
  const { budgetPlan, budgetProgress, comparing, demo } = props;
  const [sources, setSources] = useState(false);
  const budgetCard = (budgetPlan || budgetProgress !== null) && (
    <BudgetCard
      plan={budgetPlan}
      progress={budgetProgress ?? 0}
      onBuild={props.onBuildPlan}
      onClose={props.onCloseBudget}
    />
  );
  const [full, setFull] = useState(false);
  const silted = Object.values(data.blockages).filter((b) => b > 0).length;

  const sourcesCard = sources && <SourcesCard onClose={() => setSources(false)} />;
  if (props.intro) {
    return (
      <div className="pointer-events-none absolute inset-0 z-10 select-none">
        {props.intro.compare && <CompareLabels plan="Road raised" />}
        <IntroOverlay
          intro={props.intro}
          data={data}
          onPlay={props.onExplore}
          onReplay={props.onReplayIntro}
          onDemo={props.onDemo}
          onSources={() => setSources(true)}
        />
        {sourcesCard}
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {comparing && <CompareLabels />}

      <div className="absolute left-2 top-2 max-h-[calc(100%-13rem)] overflow-y-auto sm:left-3 sm:top-3">
        {!comparing && (
          <InfoPanel data={data} view={view} storm={props.storm} onSources={() => setSources(true)} />
        )}
      </div>

      <div
        className={`absolute inset-x-2 flex flex-col items-center gap-2 md:top-3 ${
          comparing ? "top-2" : "top-2 max-md:items-end md:left-80 lg:right-80"
        }`}
      >
        {comparing ? (
          <CompareCard
            data={data}
            storm={props.storm}
            brief={!full && !demo}
            onReplay={demo ? undefined : props.onReset}
            onClose={demo ? undefined : () => props.onComparing(false)}
          />
        ) : (
          !demo && (
            <button
              className="panel pointer-events-auto flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              onClick={props.onDemo}
            >
              <PlayCircle size={15} className="text-sky-300" />
              <span>
                <span className="max-md:hidden">Guided</span> <span className="max-md:capitalize">demo</span>
              </span>
            </button>
          )
        )}
      </div>

      <div
        inert={demo !== null}
        className="absolute right-3 top-3 flex w-72 flex-col items-end gap-2 max-lg:hidden">
        {selected && mode === "operate" && (
          <section className="panel pointer-events-auto w-full p-3" aria-label="Selected drain">
            <header className="flex items-center justify-between text-sm font-bold text-white">
              {selected.id} · {selected.name}
              <button onClick={props.onCloseSelected} aria-label="Close">
                <X size={14} />
              </button>
            </header>
            <label className="mt-2 block text-xs text-slate-300">
              Silt / plastic choke: <b className="text-white">{Math.round(selected.blockage * 100)}%</b>
              <input
                type="range"
                className="mt-1 w-full accent-rose-400"
                min={0}
                max={MAX_BLOCKAGE * 100}
                step={5}
                value={Math.round(selected.blockage * 100)}
                onChange={(e) => props.onBlockage(selected.id, Number(e.target.value) / 100)}
              />
            </label>
          </section>
        )}
        {(plan || progress !== null) && (
          <DispatchCard {...props} />
        )}
        {budgetCard}
      </div>

      {/* Small screens get the same cards as a bottom sheet. */}
      <div className="absolute inset-x-2 bottom-48 flex flex-col gap-2 lg:hidden">
        {selected && mode === "operate" && !plan && (
          <label className="panel pointer-events-auto block p-2 text-xs text-slate-300">
            {selected.id} choke {Math.round(selected.blockage * 100)}%
            <input
              type="range"
              className="w-full accent-rose-400"
              min={0}
              max={MAX_BLOCKAGE * 100}
              step={5}
              value={Math.round(selected.blockage * 100)}
              onChange={(e) => props.onBlockage(selected.id, Number(e.target.value) / 100)}
            />
          </label>
        )}
        {!demo && (plan || progress !== null) && <DispatchCard {...props} />}
        {budgetCard}
      </div>

      {demo && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center px-2">
          <DemoCard demo={demo} />
        </div>
      )}
      {sourcesCard}

      <div
        className={`absolute inset-x-0 bottom-2 flex-col items-center gap-2 px-2 lg:flex-row lg:items-end ${
          demo ? "hidden" : "flex"
        }`}
      >
        <div className="flex w-full min-w-0 flex-col items-center gap-2 lg:w-auto lg:flex-1">
          {(notice || hint) && (
            <p
              role="status"
              className={`panel px-3 py-1 text-center text-xs ${notice ? "text-amber-300" : "text-slate-200"}`}
            >
              {notice ?? hint}
            </p>
          )}
          {!full && (
            <nav className="panel pointer-events-auto flex max-w-full items-stretch gap-1 p-1.5" aria-label="Main tools">
              <DockButton
                icon={Ambulance}
                label="Raise road"
                sub={rupees(INTERVENTION_INFO.lifeline.cost)}
                active={mode === "plan" && tool === "lifeline" && !comparing}
                onClick={() => {
                  props.onMode("plan");
                  props.onTool("lifeline");
                }}
              />
              <DockButton icon={Lightbulb} label="Suggest plan" onClick={props.onSuggest} />
              <DockButton
                icon={Columns2}
                label="Before / After"
                active={comparing}
                onClick={() => props.onComparing(!comparing)}
              />
              <DockButton icon={RotateCcw} label="Restart storm" onClick={props.onReset} />
              <DockButton icon={SlidersHorizontal} label="All tools" onClick={() => setFull(true)} />
            </nav>
          )}
          <nav
            aria-label="All tools"
            className={`panel pointer-events-auto max-w-full items-stretch gap-1 overflow-x-auto p-1.5 md:flex-wrap md:justify-center ${full ? "flex" : "hidden"}`}
          >
            <DockButton icon={ChevronsDown} label="Fewer tools" onClick={() => setFull(false)} />
            <DockButton
              icon={Hammer}
              label="Plan & Design"
              active={mode === "plan"}
              onClick={() => props.onMode("plan")}
            />
            <DockButton
              icon={Siren}
              label="Operate & Fix"
              active={mode === "operate"}
              onClick={() => props.onMode("operate")}
            />
            <span className="mx-1 w-px bg-white/15" />
            {mode === "plan" ? (
              <>
                {TOOLS.map(({ id, icon }) => (
                  <DockButton
                    key={id}
                    icon={icon}
                    label={INTERVENTION_INFO[id].label.split(" /")[0]}
                    sub={rupees(INTERVENTION_INFO[id].cost)}
                    active={tool === id}
                    onClick={() => props.onTool(id)}
                  />
                ))}
                <DockButton icon={Lightbulb} label="Suggest plan" onClick={props.onSuggest} />
                <DockButton icon={Trash2} label="Clear works" onClick={props.onClearWorks} />
              </>
            ) : (
              <>
                <DockButton icon={Shovel} label="Random silt" onClick={props.onRandomSilt} />
                <DockButton icon={Trash2} label="Clear silt" onClick={props.onClearSilt} />
                <DockButton
                  icon={Wand2}
                  label="Optimize Desilting"
                  sub={silted ? `${silted} choked` : undefined}
                  onClick={props.onOptimize}
                />
              </>
            )}
            <span className="mx-1 w-px bg-white/15" />
            {VIEWS.map((v) => (
              <DockButton
                key={v.id}
                icon={v.icon}
                label={v.label}
                active={view === v.id}
                onClick={() => props.onView(v.id)}
              />
            ))}
            <DockButton
              icon={Columns2}
              label="Before / After"
              active={comparing}
              onClick={() => props.onComparing(!comparing)}
            />
          </nav>
        </div>

        <section className={`panel pointer-events-auto w-full max-w-80 shrink-0 p-2.5 lg:w-72 ${full ? "" : "hidden"}`} aria-label="Storm controls">
          <label className="block text-xs text-slate-300">
            <span className="flex justify-between">
              Rainfall intensity <b className="tabular-nums text-white">{rain} mm/hr</b>
            </span>
            <input
              type="range"
              className="w-full accent-sky-400"
              min={0}
              max={200}
              step={5}
              value={rain}
              onChange={(e) => props.onRain(Number(e.target.value))}
            />
          </label>
          <div className="mt-1 grid grid-cols-3 gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.rain}
                className={`chip ${props.storm === "steady" && rain === p.rain ? "chip-on" : ""}`}
                onClick={() => props.onRain(p.rain)}
              >
                {p.label}
                <span className="block text-[10px] opacity-70">{p.rain} mm/hr</span>
              </button>
            ))}
            <button className={`chip ${props.storm === "july2005" ? "chip-on" : ""}`} onClick={props.onStorm}>
              26 July 2005
              <span className="block text-[10px] opacity-70">190 mm/hr</span>
            </button>
          </div>
          <div className="mt-1.5 flex gap-1">
            <button
              className="chip flex-1"
              onClick={() => props.onPlaying(!playing)}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause size={14} className="mx-auto" /> : <Play size={14} className="mx-auto" />}
            </button>
            <button className="chip flex-1" onClick={props.onReset} aria-label="Reset storm">
              <RotateCcw size={14} className="mx-auto" />
            </button>
            {[1, 2, 4].map((s) => (
              <button
                key={s}
                className={`chip flex-1 ${speed === s ? "chip-on" : ""}`}
                onClick={() => props.onSpeed(s)}
              >
                {s}x
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function DispatchCard({ plan, progress, data, onDispatch, onClosePlan }: HudProps) {
  const dispatched = plan?.items.every((i) => !data.blockages[i.nodeId]) ?? false;
  const cost = plan?.items.reduce((s, i) => s + i.crewCost, 0) ?? 0;
  return (
    <section
      className="panel pointer-events-auto max-h-[55vh] w-full overflow-y-auto p-3"
      aria-label="Desilting dispatch"
    >
      <header className="flex items-center justify-between text-sm font-bold text-white">
        <span className="flex items-center gap-2">
          <Truck size={15} className="text-amber-300" /> Desilting Dispatch
        </span>
        <button onClick={onClosePlan} aria-label="Close dispatch">
          <X size={14} />
        </button>
      </header>
      {progress !== null || !plan ? (
        <ProgressBar label="Simulating clean-up scenarios" value={progress ?? 0} />
      ) : plan.items.length === 0 ? (
        <p className="mt-2 text-xs text-slate-300">
          No choked drains. Click a manhole to inject silt, or use Random silt.
        </p>
      ) : (
        <>
          <p className="mt-1 text-[11px] text-slate-400">
            1 hour storm at {plan.rainMmHr} mm/hr
          </p>
          <ol className="mt-2 space-y-1">
            {plan.items.map((item, i) => (
              <li key={item.nodeId} className="rounded-md bg-white/5 px-2 py-1 text-xs">
                <div className="flex justify-between text-white">
                  <b>
                    #{i + 1} {item.name}
                  </b>
                  <span>{Math.round(item.blockage * 100)}%</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>
                    {rupees(item.crewCost)} · {item.crewHours} crew-h
                  </span>
                  {item.volumeSaved >= 1 ? (
                    <span className="text-emerald-300">−{litres(item.volumeSaved)} m³</span>
                  ) : (
                    <span className="text-slate-500">no gain this storm</span>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-slate-200">
            Flood volume {litres(plan.baselineVolume)} → {litres(plan.clearedVolume)} m³ (
            <b className="text-emerald-300">−{plan.reductionPct.toFixed(0)}%</b>) for {rupees(cost)}
          </p>
          <button className="chip chip-on mt-2 w-full" onClick={onDispatch} disabled={dispatched}>
            {dispatched ? "Crews dispatched" : "Dispatch crews"}
          </button>
        </>
      )}
    </section>
  );
}
