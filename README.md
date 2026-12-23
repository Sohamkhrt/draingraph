# DrainGraph

A 3D urban drainage and flood planning simulator for a 2 km × 2 km city ward.
Everything runs in the browser: no server, database, accounts, API keys or
third-party requests.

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

## Deploy

Import the folder into Vercel. `vercel.json` sets the security headers.
On another static host, upload `out/` and copy those headers across.

## How to play

| Mode | What to do |
| --- | --- |
| Plan & Design | Pick a work, then click a tile (paving, rain garden), a manhole (tank) or a pipe (culvert). Click again to remove it. Budget ₹5 Cr. |
| Operate & Fix | Click a manhole and drag the choke slider, or use Random silt. Optimize Desilting ranks the top 5 drains; Dispatch crews clears them. |

**Guided demo** on the opening screen walks through the whole story in six steps.
**Before / After** shows the same storm on your city and on one where nothing was
done. **Suggest plan** recommends how to spend the remaining budget.

Views: Standard 3D, Drainage Network, Zoning / Runoff. Drag to orbit,
right-drag to pan, scroll to zoom.

## How the model works

- **Grid:** 64 × 64 cells of 31.25 m, fixed 2 s timestep. 1x speed is one
  simulated minute per second.
- **Runoff:** Rational Method, `Q = C·I·A`. Ponded water also soaks in at a
  rate that rises as `C` falls.
- **Surface flow:** each cell moves a share of the head difference to its four
  neighbours, never more than it holds, so depths cannot go negative.
- **Pipes:** a tree of 20 manholes draining to the river. Water a pipe cannot
  carry surcharges back onto the street.
- **Damage prevented:** a second, hidden run of the same storm and silt with no
  works and no desilting, compared using a depth-damage curve.
- **Desilting optimizer:** simulates a 30 minute design storm once per choked
  drain cleared on its own, then ranks by flood volume saved.

- **Suggest plan:** a greedy search. It re-runs the storm for each candidate work,
  adds the one that prevents the most damage per rupee, and repeats. This is a good
  plan, not a proven optimum. Both planners run in a Web Worker.

## Limits

This is a planning game, not a design tool. Terrain, pipe sizes, land values
and costs are invented for a representative ward and are not calibrated to
field data.

The Content-Security-Policy allows `'unsafe-inline'` because a static Next.js
export relies on inline bootstrap scripts. It does not allow `'unsafe-eval'`
or any external origin.
