# DrainGraph: sponge blocks for Hindmata

**Why one Mumbai junction floods every monsoon, and a drainage idea tested on its real streets.**

A short story told on a 3D model of Hindmata, Mumbai: the problem, how the drains work now, why they
fail, the proposal, the same storm old and new, cost and phasing, and what it cannot do. It runs
entirely in the browser, with no server, database, accounts, API keys or third-party requests.

Live: https://draingraph.vercel.app

## The proposal

Every 100 m block holds its first 50 mm of rain (porous paving and soak beds over a gravel store, with
a slow outlet to the old pipe), backed by the two tanks BMC already built.

Street area more than ankle deep (over 15 cm) after a one hour storm, from this model:

| Peak rain | Pipes only | With today's tanks | With sponge blocks |
| --- | --- | --- | --- |
| 65 mm/hr | 1.68 ha | 0.56 ha | none |
| 95 mm/hr | 3.32 ha | 1.2 ha | 0.08 ha |
| 190 mm/hr | 7.6 ha | 6.76 ha | 4.76 ha |

It does not stop every flood: streets stay below ankle deep up to a peak of about 70 mm/hr.
`tests/concept.test.ts` checks these figures against the simulation.

| Phase | When | Done | Cost so far (our estimate) |
| --- | --- | --- | --- |
| Pilot | Year 1 | 1 block in 10 | ₹3–12 crore |
| Half the blocks | Years 2–3 | half | ₹16–60 crore |
| Every block | Years 4–6 | 219 blocks | ₹30–120 crore |

The cost is porous paving and its base at about ₹860–3,200 per m², over a sixth of each block. It leaves
out drain cleaning, sensors, upkeep and land.

## Run it

Needs Node.js 20.9 or newer.

```bash
npm ci
npm run dev        # http://localhost:3000
npm run build      # static site in out/
npm start          # serves out/ with the production security headers
npm test           # simulation tests
npm run lint && npm run typecheck
```

Deploy by importing the repository into Vercel; `vercel.json` sets the security headers. On
another static host, upload `out/` and copy those headers across.

## How the model works

- **Grid:** 80 × 80 cells of 20 m, fixed 2 s timestep.
- **Rain:** builds to the storm's peak over 22 minutes, eases after minute 50 and stops at minute 60.
- **Runoff:** Rational Method, `Q = C·I·A`. Ponded water also soaks in, faster where `C` is lower.
- **Surface flow:** each cell moves a share of the head difference to its four neighbours, never
  more than it holds, so depths cannot go negative. Tests check that water is conserved.
- **Pipes:** 17 manholes draining to two outfalls sized for about 25 mm/hr, the capacity the CAG
  reported. Water a pipe cannot carry comes back up onto the street.
- **Sponge blocks:** each cell of a block takes in its first 50 mm. **Tanks:** 28,600 and 16,200 m³.

## Limits

- The model is not calibrated. It compares options; it is not an engineering design or a flood warning.
- The sponge stores are assumed empty when the storm starts. Days of nonstop rain would fill them.
- The slow release between storms, water sensors, high water table, tides and clogged paving are not simulated.
- Mumbai's pipe map is not public, so the drain network is inferred from streets and slopes.
- The low spot at Hindmata is deepened by up to 1 m, because satellite data smooths it out.

## How it compares with flood reports

With the pipes alone (no tanks) and 190 mm in one hour (about the heaviest hour of 26 July 2005, measured at
Santacruz, 9 km north: [NIDM journal](https://nidm.gov.in/journal/PDF/Journal/Journal20092/Journal20092b.pdf)):

| Place | Reported | Model |
| --- | --- | --- |
| Hindmata to Parel TT | [floods every year, up to about four feet](https://citizenmatters.in/hindmata-junction-mumbai-flooding-bmc/) | about 0.3 m at the junction, 1 to 2.3 m from the flyover to Parel TT. Partly built in: we deepened this low spot. |
| Dadar TT | [waterlogged in 2020](https://www.pressreader.com/india/hindustan-times-st-mumbai/20200805/281659667382638) | **Misses:** about 0.2 m |
| KEM Hospital | [ground-floor wards knee deep, August 2017](https://www.newslaundry.com/2017/08/29/mumbairains-when-floodwater-invaded-kem-hospital-wards) | **Misses:** streets nearly dry |

The last two rows compare different storms, so they are a rough check, not a calibration.

## Sources

Map data © OpenStreetMap contributors (ODbL), Google Open Buildings and TomTom via Overture Maps;
heights from Google Open Buildings 2.5D Temporal (CC BY 4.0); ground from Copernicus DEM GLO-30.
Full credits and rebuild steps are in [scripts/data](scripts/data/README.md). Sources for drain capacity, tanks and prices are linked inside the app under "Sources and estimates".

## Security

The Content-Security-Policy allows `'unsafe-inline'` because a static Next.js export relies on
inline bootstrap scripts. It does not allow `'unsafe-eval'` or any external origin.
