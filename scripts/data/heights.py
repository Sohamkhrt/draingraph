"""Clips Google Open Buildings 2.5D Temporal (2023) to the neighbourhood: heights and building presence.

    python3 -I heights.py DIR      (DIR holds the m_3b_EPSG_32643_2023_06_30.json manifest)
"""
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.merge import merge

DIR = Path(sys.argv[1])
MARGIN = 900
cx, cy = Transformer.from_crs(4326, 32643, always_xy=True).transform(72.8418, 19.0078)
bounds = (cx - MARGIN, cy - MARGIN, cx + MARGIN, cy + MARGIN)

manifest = json.loads((DIR / "m_3b_EPSG_32643_2023_06_30.json").read_text())
urls = []
for tileset in manifest["tilesets"]:
    for source in tileset["sources"]:
        affine, size = source["affineTransform"], source["dimensions"]
        x0, y1 = affine["translateX"], affine["translateY"]
        x1 = x0 + size["width"] * affine["scaleX"]
        y0 = y1 + size["height"] * affine["scaleY"]
        if x0 < bounds[2] and x1 > bounds[0] and y0 < bounds[3] and y1 > bounds[1]:
            urls.append(manifest["uriPrefix"] + source["uris"][0])

files = [rasterio.open("/vsicurl/" + u.replace("gs://", "https://storage.googleapis.com/")) for u in urls]
bands, transform = merge(files, bounds=bounds)
np.savez_compressed(DIR / "hts.npz", a=bands.astype("float32"), t=np.array(transform)[:6])
print(len(urls), "tiles", bands.shape)
