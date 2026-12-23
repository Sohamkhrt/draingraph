"""Downloads the Hindmata extract of Overture Maps as parquet, reading only the row groups it needs.

    python3 -I overture.py OUT_DIR
"""
import io
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq
import requests

HOST = "https://overturemaps-us-west-2.s3.amazonaws.com/"
RELEASE = "release/2026-12-16.0/"
THEMES = {
    "bld": "theme=buildings/type=building/",
    "seg": "theme=transportation/type=segment/",
    "lu": "theme=base/type=land_use/",
    "places": "theme=places/type=place/",
}
WEST, EAST, SOUTH, NORTH = 72.830, 72.856, 18.996, 19.022

session = requests.Session()
session.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=64, max_retries=4))


class RemoteFile(io.RawIOBase):
    """Seekable file backed by HTTP range requests."""

    def __init__(self, key, size):
        self.url, self.size, self.pos = HOST + key, size, 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = offset + (0, self.pos, self.size)[whence]
        return self.pos

    def read(self, count=-1):
        count = self.size - self.pos if count < 0 else count
        if count == 0:
            return b""
        span = f"bytes={self.pos}-{self.pos + count - 1}"
        reply = session.get(self.url, headers={"Range": span}, timeout=60)
        reply.raise_for_status()
        self.pos += len(reply.content)
        return reply.content


def list_files(prefix):
    files, token = [], None
    while True:
        params = {"list-type": 2, "prefix": RELEASE + prefix}
        if token:
            params["continuation-token"] = token
        page = session.get(HOST, params=params, timeout=60).text
        files += re.findall(r"<Key>([^<]*)</Key>.*?<Size>(\d+)</Size>", page)
        more = re.search(r"<NextContinuationToken>([^<]*)", page)
        if not more:
            return [(key, int(size)) for key, size in files if key.endswith("parquet")]
        token = more[1]


def rows_in_box(entry):
    file = pq.ParquetFile(RemoteFile(*entry))
    meta = file.metadata
    column = {meta.row_group(0).column(i).path_in_schema: i for i in range(meta.num_columns)}

    def stats(group, name):
        return meta.row_group(group).column(column[f"bbox.{name}"]).statistics

    groups = [
        g
        for g in range(meta.num_row_groups)
        if stats(g, "xmin").min < EAST
        and stats(g, "xmax").max > WEST
        and stats(g, "ymin").min < NORTH
        and stats(g, "ymax").max > SOUTH
    ]
    if not groups:
        return None
    table = file.read_row_groups(groups)
    bbox = table["bbox"].combine_chunks()
    side = lambda name: pc.struct_field(bbox, name)
    across = pc.and_(pc.less(side("xmin"), EAST), pc.greater(side("xmax"), WEST))
    down = pc.and_(pc.less(side("ymin"), NORTH), pc.greater(side("ymax"), SOUTH))
    return table.filter(pc.and_(across, down))


out = Path(sys.argv[1])
for name, prefix in THEMES.items():
    with ThreadPoolExecutor(16) as pool:
        found = [t for t in pool.map(rows_in_box, list_files(prefix)) if t is not None and len(t)]
    table = pa.concat_tables(found, promote_options="permissive")
    pq.write_table(table, out / f"{name}.parquet")
    print(name, len(table))
