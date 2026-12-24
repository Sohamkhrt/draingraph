# DrainGraph

**Mumbai's 2005 cloudburst is hitting Hindmata, and an ambulance has to reach KEM Hospital.
Which drains do you clear, and what do you build, to keep the road open?**

DrainGraph is a 3D flood simulator for a real 1.6 km × 1.6 km piece of Mumbai: 1,900 real
buildings, the real streets and flyovers, and ground levels from satellite data. It runs
entirely in the browser, with no server, database, accounts, API keys or third-party requests.

Live: https://draingraph.vercel.app

## What it shows

The site opens with a 20 second story that plays by itself: the storm hits, the ambulance gets
stuck, the road is raised, the ambulance gets through. **Try it yourself** then opens a simple
planner; **All tools** and **Details** show the rest.

The longer guided demo plays the rain recorded at Santacruz on 26 July 2005 (190 mm in the first hour)
on Hindmata with choked drains. In the model:

| After one hour | Do nothing | Clear 5 drains | Spend the budget |
| --- | --- | --- | --- |
| Hospital cut off | 50 min | 49 min | **0 min** |
| Flood water | 1,41,490 m³ | 1,29,821 m³ | 1,10,913 m³ |
| Estimated damage | ₹26.6 Cr | ₹24.4 Cr | ₹21.0 Cr |

Clearing drains and storing water help, but in a storm this size they only delay the moment the
road closes. Raising the lowest stretch of Dr Ambedkar Road keeps the ambulance moving.
The budget is ₹130 crore, what BMC reportedly spent on the Hindmata tanks and pumps.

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

## How to play

These modes are under **All tools**.

| Mode | What to do |
| --- | --- |
| Plan & Design | Pick a work, then click a tile (paving, rain garden), a manhole (tank, raised road) or a pipe (culvert). Click again to remove it. |
| Operate & Fix | Click a manhole and drag the choke slider, or use Random silt. Optimize Desilting ranks the top 5 drains; Dispatch crews clears them. |

**Before / After** shows the same storm on your plan and on a ward where nothing was done.
**Suggest plan** recommends how to spend the remaining budget. Drag to orbit, right-drag to pan,
scroll to zoom.

## How the model works

- **Grid:** 80 × 80 cells of 20 m, fixed 2 s timestep. 1x speed is one simulated minute per second.
- **Runoff:** Rational Method, `Q = C·I·A`. Ponded water also soaks in, faster where `C` is lower.
- **Surface flow:** each cell moves a share of the head difference to its four neighbours, never
  more than it holds, so depths cannot go negative. Tests check that water is conserved.
- **Pipes:** 17 manholes draining to two outfalls sized for about 25 mm/hr, the capacity the CAG
  reported. Water a pipe cannot carry comes back up onto the street.
- **Ambulance:** shortest route over the real street graph that avoids water deeper than 30 cm.
- **Do nothing:** a second, hidden run of the same storm and silt, for a fair comparison.
- **Optimize Desilting:** simulates a one hour storm once per choked drain cleared on its own, then
  ranks by flood volume saved.
- **Suggest plan:** raises the road where the ambulance route floods, then repeatedly adds the work
  that prevents the most damage per rupee. A good plan, not a proven optimum. Both planners run in
  a Web Worker.

## What is real and what is estimated

Real: building outlines and heights, streets, flyovers, railway, ground levels at 30 m resolution,
and the July 2005 rainfall.

Estimated:

- **The drain network.** Mumbai's pipe map is not public, so it is inferred from streets and slopes.
- **The storm's location.** The rain was measured at Santacruz, about 9 km north. Colaba, to the
  south, recorded only 74 mm that day. This is a "what if that storm hit Hindmata" test.
- **The low spot** at Hindmata is deepened by up to 1 m, because satellite data smooths it out.
- **People, traffic, damage and costs** are planning-grade figures. The raised road's ₹20 crore per
  180 m section is our assumption.

This is a planning tool for comparing options, not an engineering design or a flood warning.

## Sources

Map data © OpenStreetMap contributors (ODbL), Google Open Buildings and TomTom via Overture Maps;
heights from Google Open Buildings 2.5D Temporal (CC BY 4.0); ground from Copernicus DEM GLO-30.
Full credits and rebuild steps are in [scripts/data](scripts/data/README.md). Rainfall, drain
capacity and budget sources are linked inside the app under "What is real and what is estimated".

## Security

The Content-Security-Policy allows `'unsafe-inline'` because a static Next.js export relies on
inline bootstrap scripts. It does not allow `'unsafe-eval'` or any external origin.
