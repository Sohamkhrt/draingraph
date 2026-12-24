/** The end-of-storm summary, made to be read in one screenshot. */
import { COIN, INTERVENTION_INFO, spent } from "@/sim/interventions";
import type { Intervention, InterventionKind } from "@/sim/types";

const PLURAL: Record<InterventionKind, string> = { bioswale: "Rain gardens", culvert: "Bigger pipes", tank: "Tanks" };

const coins = (n: number) => (n === 1 ? "1 coin" : `${n} coins`);
const rupees = (amount: number) =>
  amount >= 1_00_00_000 ? `₹${amount / 1_00_00_000} crore` : `₹${amount / 1_00_000} lakh`;

export function PlanCard({
  storm,
  peak,
  works,
  stars,
  cutPct,
}: {
  storm: string;
  peak: number;
  works: Intervention[];
  stars: number;
  cutPct: number;
}) {
  const total = spent(works);
  return (
    <article className="card" aria-label="Your result">
      <h2 className="text-2xl leading-tight">My plan for Hindmata</h2>
      <p className="opacity-70">
        {storm}, up to {peak} mm an hour
      </p>
      <p className="text-5xl tracking-widest text-amber-600" role="img" aria-label={`${stars} of 3 stars`}>
        {"★".repeat(stars)}
        {"☆".repeat(3 - stars)}
      </p>
      <p className="text-2xl leading-tight">
        {cutPct > 0 ? `${cutPct}% less flooding` : "No less flooding"}
        <span className="block text-base opacity-70">than with nothing built</span>
      </p>
      <ul className="border-y-2 border-dashed border-slate-400 py-1 text-lg">
        {(Object.keys(PLURAL) as InterventionKind[]).map((kind) => {
          const built = works.filter((w) => w.kind === kind).length;
          if (!built) return null;
          return (
            <li key={kind} className="flex justify-between gap-2">
              <span>
                {built} × {(built > 1 ? PLURAL[kind] : INTERVENTION_INFO[kind].label).toLowerCase()}
              </span>
              <span>{coins((built * INTERVENTION_INFO[kind].cost) / COIN)}</span>
            </li>
          );
        })}
        {!works.length && <li>Nothing built</li>}
      </ul>
      <p className="text-xl">
        Cost: {coins(total / COIN)}
        {total > 0 && ` (${rupees(total)})`}
      </p>
      <p className="text-sm opacity-70">DrainGraph game estimate, not a flood forecast</p>
    </article>
  );
}
