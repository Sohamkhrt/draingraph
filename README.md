# DrainGraph: Beat the Monsoon

**You have ₹5 Cr to protect a real Mumbai road before the cloudburst hits.**

DrainGraph is a hand-drawn drainage game set in Hindmata, Mumbai: a real piece of the city with
its buildings, streets and ground levels. It runs entirely in the browser, with no server,
database, accounts, API keys or third-party requests.

Live: https://draingraph.vercel.app

## The game

You have 10 coins (₹50 lakh each) and three tools.

| Tool | Coins | What it does |
| --- | --- | --- |
| Rain garden | 1 | soaks rain up |
| Bigger pipe | 2 | carries it away |
| Tank | 3 | stores it below |

Tap the dashed circles to build, then start the rain. A storm lasts 60 seconds. Twice a drain
clogs; tap the red scribble to clear it. You get up to three stars for how much lower the flood
peak is than in the same storm with nothing built, and you can flip between the two maps. After
the first storm (65 mm/hr) comes a bigger one (95 mm/hr).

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
- **Clogs:** a clogged drain takes in and passes on 65% less.

## What is real and what is estimated

Real: building outlines, streets, railway and ground levels at 30 m resolution.

Estimated:

- **The drain network.** Mumbai's pipe map is not public, so it is inferred from streets and slopes.
- **The storms, clogs and coins** are game rules, not forecasts or a tender.
- **The low spot** at Hindmata is deepened by up to 1 m, because satellite data smooths it out.

This compares options. It is not an engineering design or a flood warning.

## How it compares with flood reports

With nothing built and 190 mm in one hour (about the heaviest hour of 26 July 2005, measured at
Santacruz, 9 km north: [NIDM journal](https://nidm.gov.in/journal/PDF/Journal/Journal20092/Journal20092b.pdf)):

| Place | Reported | Model |
| --- | --- | --- |
| Hindmata to Parel TT | [floods every year, up to about four feet](https://citizenmatters.in/hindmata-junction-mumbai-flooding-bmc/) | 0.3 m at the junction, 1.3 to 2.3 m from the flyover to Parel TT. Partly built in: we deepened this low spot. |
| Dadar TT | [waterlogged in 2020](https://www.pressreader.com/india/hindustan-times-st-mumbai/20200805/281659667382638) | **Misses:** about 0.2 m |
| KEM Hospital | [ground-floor wards knee deep, August 2017](https://www.newslaundry.com/2017/08/29/mumbairains-when-floodwater-invaded-kem-hospital-wards) | **Misses:** streets nearly dry |

The last two rows compare different storms, so they are a rough check, not a calibration.

## Green or grey?

We checked whether rain gardens and pipes or tanks do more together than the sum of what each
does alone. In this model they do not: in every combination tried, the pair cut less than the
sum. A mix can still be the best use of 10 coins in the first storm.

## Sources

Map data © OpenStreetMap contributors (ODbL), Google Open Buildings and TomTom via Overture Maps;
heights from Google Open Buildings 2.5D Temporal (CC BY 4.0); ground from Copernicus DEM GLO-30.
Full credits and rebuild steps are in [scripts/data](scripts/data/README.md). Drain
capacity sources are linked inside the app under "Sources and estimates".

## Security

The Content-Security-Policy allows `'unsafe-inline'` because a static Next.js export relies on
inline bootstrap scripts. It does not allow `'unsafe-eval'` or any external origin.
