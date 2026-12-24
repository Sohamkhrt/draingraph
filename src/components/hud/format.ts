/** "₹1.2 Cr", "₹35L". */
export function money(value: number): string {
  if (value >= 1e7) return `₹${Number((value / 1e7).toFixed(2))} Cr`;
  if (value >= 1e5) return `₹${Math.round(value / 1e5)}L`;
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

/** Budget readout with fixed decimals, so it never jitters. */
export const crore = (value: number) => `₹${(value / 1e7).toFixed(2)} Cr`;

export const count = (v: number) => Math.round(v).toLocaleString("en-IN");
