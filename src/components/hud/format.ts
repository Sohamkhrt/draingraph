import type { Storm } from "@/sim/session";

export function rupees(value: number): string {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(2)} Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(1)} L`;
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `T+${h}:${String(m).padStart(2, "0")}`;
}

export const litres = (v: number) => Math.round(v).toLocaleString("en-IN");

export const minutes = (seconds: number) => `${Math.round(seconds / 60)} min`;

/** Clock time during the recorded storm, which began at 14:30; elapsed time otherwise. */
export function stormClock(seconds: number, storm: Storm): string {
  if (storm !== "july2005") return clock(seconds);
  const m = 14 * 60 + 30 + Math.floor(seconds / 60);
  return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, "0")}`;
}
