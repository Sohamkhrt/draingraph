"use client";

const LINKS: [string, string, string][] = [
  ["Buildings and streets", "© OpenStreetMap contributors, available under the Open Database License. Also Google Open Buildings and TomTom, all via Overture Maps, December 2026", "https://www.openstreetmap.org/copyright"],
  ["Shops and offices", "Overture Maps places: Meta, Microsoft, Foursquare, AllThePlaces and others", "https://docs.overturemaps.org/attribution/"],
  ["Building heights", "Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0)", "https://sites.research.google/gr/open-buildings/temporal/"],
  ["Ground levels", "Copernicus DEM GLO-30, © DLR 2010–2014 and © Airbus Defence and Space 2014–2018, provided under Copernicus by the EU and ESA", "https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM"],
  ["The heaviest hour of 26 July 2005", "National Institute of Disaster Management journal, 2009", "https://nidm.gov.in/journal/PDF/Journal/Journal20092/Journal20092b.pdf"],
  ["Drains carry about 25 mm/hr", "Comptroller and Auditor General, reported by Scroll, 2019", "https://scroll.in/latest/929249"],
  ["Hindmata floods every year, up to about four feet; tank works ran July to October 2021", "Citizen Matters, 2022", "https://citizenmatters.in/hindmata-junction-mumbai-flooding-bmc/"],
  ["Tank sizes used: 28,600 and 16,200 cubic metres", "BMC District Disaster Management Plan", "https://dm.mcgm.gov.in/assets/pdf/Disaster%20Management%20Plan-%20City.pdf"],
  ["Hindmata tanks cost ₹130 crore, with more spent to enlarge them", "Mumbai Live", "https://www.mumbailive.com/en/infrastructure/mumbai-bmc-to-extend-underground-water-tanks-at-hindmata-69250"],
  ["Porous paving prices, ₹40–150 per square foot before the base", "Studio Matrx, a commercial price guide", "https://www.studiomatrx.org/guides/grass-pavers-permeable-flooring-india"],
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
          We ran the pipes alone, without tanks, and 190 mm in one hour, about the heaviest hour of 26 July 2005, which was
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
          <li>The sponge blocks: each holds 50 mm, which needs about 500 m³ of store, for example 0.3 m deep over a sixth of the block.</li>
          <li>Cost: porous paving and its base at about ₹860–3,200 per m² over that area, for 219 blocks.</li>
          <li>The years in the plan are our judgement.</li>
          <li>Ground under the buildings is worked out from satellite heights, and the low spot at Hindmata is deepened by up to 1 m to match flood reports.</li>
        </ul>
      </section>
    </div>
  );
}
