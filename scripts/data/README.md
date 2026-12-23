# Hindmata data

`src/data/ward.json` and `src/data/scene.json` are built once from open data and committed,
so the app needs none of this at run time.

Needs Python 3 with `requests pyarrow numpy scipy shapely pyproj rasterio`.

1. Make an empty `DIR`.
2. `overture.py DIR` downloads buildings, streets, land use and places from Overture Maps
   release 2026-12-16.0.
3. Put the Google Open Buildings 2.5D Temporal manifest `m_3b_EPSG_32643_2023_06_30.json`
   in `DIR`, then run `heights.py DIR`.
4. Put the two Copernicus DEM GLO-30 tiles covering 72.8 E, 18.9 to 19.1 N in `DIR` as
   `dem.tif` (N18) and `demN.tif` (N19).
5. `prepare.py DIR`, then `bake.py DIR src/data`.

Run each with `python3 -I`.

## What is estimated

- Ground levels are the 30 m satellite surface with buildings taken out, then the bowl at
  Hindmata is deepened by up to 1 m, because 30 m data smooths it away.
- The drain network in `src/sim/ward.ts` is inferred. Mumbai's pipe map is not public.

## Licences

- Overture Maps buildings and streets contain OpenStreetMap data, © OpenStreetMap
  contributors, ODbL, plus Google Open Buildings and TomTom data under the same licence. Overture
  places come from Meta, Microsoft, Foursquare, AllThePlaces and others (CDLA Permissive 2.0,
  Apache 2.0, CC0). The derived files in `src/data` are therefore offered under ODbL too.
- Google Open Buildings, CC BY 4.0.
- Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018,
  provided under COPERNICUS by the European Union and ESA; all rights reserved.
