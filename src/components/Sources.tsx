"use client";

const LINKS: [string, string, string][] = [
  ["Buildings and streets", "© OpenStreetMap contributors, available under the Open Database License. Also Google Open Buildings and TomTom, all via Overture Maps, December 2026", "https://www.openstreetmap.org/copyright"],
  ["Shops and offices", "Overture Maps places: Meta, Microsoft, Foursquare, AllThePlaces and others", "https://docs.overturemaps.org/attribution/"],
  ["Building heights", "Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0)", "https://sites.research.google/gr/open-buildings/temporal/"],
  ["Ground levels", "Copernicus DEM GLO-30, © DLR 2010–2014 and © Airbus Defence and Space 2014–2018, provided under Copernicus by the EU and ESA", "https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM"],
  ["The heaviest hour of 26 July 2005", "National Institute of Disaster Management journal, 2009", "https://nidm.gov.in/journal/PDF/Journal/Journal20092/Journal20092b.pdf"],
  ["Drains carry about 25 mm/hr", "Comptroller and Auditor General, reported by Scroll, 2019", "https://scroll.in/latest/929249"],
  ["Hindmata floods every year, up to about four feet", "Citizen Matters, 2022", "https://citizenmatters.in/hindmata-junction-mumbai-flooding-bmc/"],
];

export function Sources({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-20 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Sources and estimates"
        className="max-h-full w-full max-w-lg overflow-y-auto border-2 border-slate-800 bg-[#fbfaf4] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between text-2xl">
          What is real and what is estimated
          <button className="link" onClick={onClose} autoFocus>
            Close
          </button>
        </header>
        <ul className="mt-3 space-y-2">
          {LINKS.map(([what, who, href]) => (
            <li key={what}>
              <a className="text-lg underline" href={href} target="_blank" rel="noopener noreferrer">
                {what}
              </a>
              <span className="block text-sm opacity-70">{who}</span>
            </li>
          ))}
        </ul>
        <h3 className="mt-4 text-xl">How the model compares with reports</h3>
        <p>
          We ran it with nothing built and 190 mm in one hour, about the heaviest hour of 26 July 2005, which was
          measured at Santacruz, 9 km north.
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>
            Agrees: deep water from Hindmata flyover to Parel TT, a known trouble spot. This is partly built in,
            because we deepened that low spot ourselves.
          </li>
          <li>
            Misses: Dadar TT is{" "}
            <a className="underline" href="https://www.pressreader.com/india/hindustan-times-st-mumbai/20200805/281659667382638" target="_blank" rel="noopener noreferrer">
              reported waterlogged
            </a>
            , but our model puts only about 20 cm there.
          </li>
          <li>
            Misses: KEM Hospital’s ground-floor wards{" "}
            <a className="underline" href="https://www.newslaundry.com/2017/08/29/mumbairains-when-floodwater-invaded-kem-hospital-wards" target="_blank" rel="noopener noreferrer">
              flooded knee deep in August 2017
            </a>
            , but our model leaves the streets there nearly dry.
          </li>
        </ul>
        <h3 className="mt-4 text-xl">Estimated by us</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>The drain network. Mumbai doesn’t publish its pipes, so ours are inferred from the streets and slopes.</li>
          <li>The two storms (65 and 95 mm/hr), the clogged drains and the 10 coins (₹50 lakh each) are game rules, not forecasts or a real tender.</li>
          <li>Ground under the buildings is worked out from satellite heights, and the low spot at Hindmata is deepened by up to 1 m to match flood reports.</li>
        </ul>
      </section>
    </div>
  );
}
