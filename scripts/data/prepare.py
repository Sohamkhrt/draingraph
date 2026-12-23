"""Moves the downloads into one local frame, gives buildings heights and estimates bare ground.

    python3 -I prepare.py DIR      (writes DIR/p.pkl and DIR/dtm.npy)
"""
import pickle
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely.wkb
from pyproj import Transformer
from rasterio.features import geometry_mask
from rasterio.merge import merge
from rasterio.transform import Affine
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely.geometry import box, mapping
from shapely.ops import transform

DIR = Path(sys.argv[1])
HALF, MARGIN = 800, 900
to_utm = Transformer.from_crs(4326, 32643, always_xy=True)
CX, CY = to_utm.transform(72.8418, 19.0078)
FRAME = box(-HALF, -HALF, HALF, HALF)


def local(geometry):
    """Metres east and south of the centre."""

    def move(x, y, z=None):
        east, north = to_utm.transform(x, y)
        return np.array(east) - CX, CY - np.array(north)

    return transform(move, geometry)


def read(name):
    rows = []
    for row in pq.read_table(DIR / f"{name}.parquet").to_pylist():
        row["g"] = local(shapely.wkb.loads(row.pop("geometry")))
        if row["g"].intersects(FRAME):
            row["n"] = (row["names"] or {}).get("primary")
            rows.append(row)
    return rows


buildings, roads, land, places = (read(n) for n in ("bld", "seg", "lu", "places"))

# --- building heights: 70th percentile of the 0.5 m height raster inside each outline
raster = np.load(DIR / "hts.npz")["a"]
height, presence = raster[1], raster[2]
pixels = Affine(0.5, 0, -MARGIN, 0, 0.5, -MARGIN)
for b in buildings:
    x0, y0, x1, y1 = b["g"].bounds
    col, row = max(0, int((x0 + MARGIN) * 2)), max(0, int((y0 + MARGIN) * 2))
    part = height[row : int((y1 + MARGIN) * 2) + 1, col : int((x1 + MARGIN) * 2) + 1]
    values = np.array([0.0])
    if part.size:
        outside = geometry_mask([mapping(b["g"])], part.shape, pixels * Affine.translation(col, row), all_touched=True)
        values = part[~outside]
    tall = values[values > 1]
    b["h"] = float(np.percentile(tall, 70)) if tall.size > 4 else 0

# --- bare ground: the satellite surface model minus the mean building height around each
# mostly open pixel, then a low percentile of its neighbours within about 70 m
surface, at = merge([DIR / "dem.tif", DIR / "demN.tif"], bounds=(72.831, 18.997, 72.853, 19.0185))
surface = surface[0]
rows, cols = np.mgrid[: surface.shape[0], : surface.shape[1]]
X, Y = to_utm.transform(at.c + (cols + 0.5) * at.a, at.f + (rows + 0.5) * at.e)
X, Y = X - CX, CY - Y
built_height = gaussian_filter(np.where(presence > 0.5, height, 0), 25)
built_share = gaussian_filter((presence > 0.5).astype(float), 25)


def sample(grid):
    return map_coordinates(grid, [(Y + MARGIN) * 2, (X + MARGIN) * 2], order=1, mode="nearest")


is_open = (np.abs(X) < 890) & (np.abs(Y) < 890) & (sample(built_share) < 0.25)
points = np.c_[X[is_open], Y[is_open]]
values = (surface - 0.55 * sample(built_height))[is_open]
order = np.argsort(values)
centres = np.arange(-HALF + 10, HALF, 20)
ground = np.empty((80, 80))
for j, y in enumerate(centres):
    for i, x in enumerate(centres):
        distance2 = ((points - (x, y)) ** 2).sum(axis=1)
        weight = np.cumsum(np.exp(-distance2 / 2 / 70**2)[order])
        ground[j, i] = values[order][np.searchsorted(weight, 0.3 * weight[-1])]
np.save(DIR / "dtm.npy", gaussian_filter(ground, 2.0))
with open(DIR / "p.pkl", "wb") as file:
    pickle.dump((buildings, roads, land, places), file)
print(len(buildings), "buildings", len(roads), "road segments")
