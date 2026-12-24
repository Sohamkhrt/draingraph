# DrainGraph: Beat the Monsoon

**You have ₹5 Cr to protect a real Mumbai road before the cloudburst hits.**

DrainGraph is a 3D urban drainage strategy game set in Hindmata, Mumbai: a real 1.6 km × 1.6 km
piece of the city with its buildings, streets and ground levels. It runs entirely in the browser,
with no server, database, accounts, API keys or third-party requests.

Live: https://draingraph.vercel.app

## The game

1. **Plan.** Place permeable paving (₹35L), rain gardens (₹50L), detention tanks (₹1.2 Cr) and box
   culverts (₹90L) on the glowing sites. No rain falls while you think.
2. **Storm.** A 60 second round is a one hour storm. Twice, silt chokes a drain; send a crew
   (₹10L) before the water backs up onto the street.
3. **Results.** A grade from S to F for flood cut (60 points), damage prevented per rupee
   (25) and sponge-city works (15), measured against the same storm with ₹0 spent. The Engineer's
   Note replays your storm to find one more work that would have helped.

Two scenarios: **Ward A** (65 mm/hr) and **Ward B** (95 mm/hr).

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

- **Grid:** 80 × 80 cells of 20 m, fixed 2 s timestep. One second on screen is one minute of storm.
- **Rain:** builds to the scenario's peak by second 22 and eases after second 50.
- **Runoff:** Rational Method, `Q = C·I·A`. Ponded water also soaks in, faster where `C` is lower.
- **Surface flow:** each cell moves a share of the head difference to its four neighbours, never
  more than it holds, so depths cannot go negative. Tests check that water is conserved.
- **Pipes:** 17 manholes draining to two outfalls sized for about 25 mm/hr, the capacity the CAG
  reported. Water a pipe cannot carry comes back up onto the street.
- **Silt:** a choked node takes in and passes on 65% less.
- **Ambulance:** shortest route to KEM Hospital over the real street graph, avoiding water deeper
  than 30 cm.

## What is real and what is estimated

Real: building outlines and heights, streets, flyovers, railway and ground levels at 30 m
resolution.

Estimated:

- **The drain network.** Mumbai's pipe map is not public, so it is inferred from streets and slopes.
- **The storms, silt events and budget** are game scenarios, not forecasts or a tender.
- **The low spot** at Hindmata is deepened by up to 1 m, because satellite data smooths it out.
- **People, traffic, damage and costs** are planning-grade figures.

This compares options. It is not an engineering design or a flood warning.

## Sources

Map data © OpenStreetMap contributors (ODbL), Google Open Buildings and TomTom via Overture Maps;
heights from Google Open Buildings 2.5D Temporal (CC BY 4.0); ground from Copernicus DEM GLO-30.
Full credits and rebuild steps are in [scripts/data](scripts/data/README.md). Drain
capacity sources are linked inside the app under "Sources and estimates".

## Security

The Content-Security-Policy allows `'unsafe-inline'` because a static Next.js export relies on
inline bootstrap scripts. It does not allow `'unsafe-eval'` or any external origin.
