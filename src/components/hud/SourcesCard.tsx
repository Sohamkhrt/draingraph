"use client";

import { X } from "lucide-react";

const LINKS: [string, string, string][] = [
  ["Buildings and streets", "© OpenStreetMap contributors, available under the Open Database License. Also Google Open Buildings and TomTom, all via Overture Maps, December 2026", "https://www.openstreetmap.org/copyright"],
  ["Shops and offices", "Overture Maps places: Meta, Microsoft, Foursquare, AllThePlaces and others", "https://docs.overturemaps.org/attribution/"],
  ["Building heights", "Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0)", "https://sites.research.google/gr/open-buildings/temporal/"],
  ["Ground levels", "Copernicus DEM GLO-30, © DLR 2010–2014 and © Airbus Defence and Space 2014–2018, provided under Copernicus by the EU and ESA", "https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM"],
  ["26 July 2005 rain and tide", "National Institute of Disaster Management journal, 2009", "https://nidm.gov.in/journal/PDF/Journal/Journal20092/Journal20092b.pdf"],
  ["Drains carry about 25 mm/hr", "Comptroller and Auditor General, reported by Scroll, 2019", "https://scroll.in/latest/929249"],
  ["₹130 crore tanks and pumps", "Free Press Journal, 2023", "https://www.freepressjournal.in/mumbai/mumbai-bmc-increases-capacity-of-dadar-underground-water-tank-to-prevent-monsoon-flooding"],
  ["Why Hindmata floods", "Citizen Matters, 2022", "https://citizenmatters.in/hindmata-junction-mumbai-flooding-bmc/"],
];

export function SourcesCard({ onClose }: { onClose: () => void }) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-slate-950/60 p-4" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Sources and estimates"
        className="panel max-h-full w-full max-w-lg overflow-y-auto bg-slate-900/95 p-5 text-sm text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between text-base font-bold text-white">
          What is real and what is estimated
          <button onClick={onClose} aria-label="Close sources" autoFocus>
            <X size={16} />
          </button>
        </header>
        <ul className="mt-3 space-y-2">
          {LINKS.map(([what, who, href]) => (
            <li key={what}>
              <a className="font-semibold text-sky-300 underline" href={href} target="_blank" rel="noopener noreferrer">
                {what}
              </a>
              <span className="block text-xs text-slate-400">{who}</span>
            </li>
          ))}
        </ul>
        <h3 className="mt-4 font-bold text-white">Estimated by us</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-300">
          <li>The drain network. Mumbai doesn’t publish its pipes, so ours are inferred from the streets and slopes.</li>
          <li>The July 2005 rain was measured at Santacruz, about 9 km north. Colaba, to the south, recorded only 74 mm that day. We ask what happens if the Santacruz storm hits Hindmata.</li>
          <li>Today’s buildings and roads stand in for those of 2005.</li>
          <li>Ground under the buildings is worked out from satellite heights, and the low spot at Hindmata is deepened by up to 1 m to match flood reports.</li>
          <li>Residents are spread by floor area at 29,800 per km², from the ward’s 1991 census count.</li>
          <li>Traffic is illustrative. Work costs and damage are planning-grade figures, not quotes.</li>
          <li>An ambulance is assumed to stop at 30 cm of water. Flyovers are left out of its route.</li>
        </ul>
      </section>
    </div>
  );
}
