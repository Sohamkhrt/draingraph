/** How one sponge block works, as a sketch. */
export function BlockDiagram() {
  return (
    <svg viewBox="0 0 300 170" className="w-full shrink-0 text-[13px]" role="img" aria-label="Inside a sponge block: porous paving and soak beds over a gravel store with a slow outlet to the pipe">
      <g stroke="#22303f" strokeWidth="2" fill="none">
        <path d="M14 46 L14 16 L52 6 L90 16 L90 46" fill="#fff" />
        <path d="M90 24 C104 24 106 30 108 46" />
      </g>
      <rect x="10" y="46" width="112" height="12" fill="#c9c4b8" stroke="#22303f" />
      <rect x="122" y="46" width="70" height="18" fill="#bfe0b0" stroke="#22303f" />
      <rect x="192" y="46" width="98" height="12" fill="#c9c4b8" stroke="#22303f" strokeDasharray="6 3" />
      <rect x="10" y="64" width="280" height="44" fill="#efe6cf" stroke="#22303f" />
      <g fill="#3b82c4">
        <rect x="11" y="86" width="278" height="21" opacity="0.7" />
      </g>
      {[134, 146, 158, 172].map((x) => (
        <path key={x} d={`M${x} 46 q-3 -12 -6 -14 M${x} 46 q3 -10 7 -12`} stroke="#2f8a4c" strokeWidth="2" fill="none" />
      ))}
      <path d="M270 108 L270 138" stroke="#22303f" strokeWidth="4" />
      <rect x="150" y="138" width="140" height="16" rx="8" fill="#6b7280" />
      <g fill="#22303f">
        <text x="16" y="78">gravel store</text>
        <text x="122" y="24">soak bed</text>
        <text x="200" y="40">porous paving</text>
        <text x="150" y="132">slow outlet</text>
        <text x="150" y="168">old pipe</text>
      </g>
    </svg>
  );
}
