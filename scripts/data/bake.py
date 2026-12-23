"""Turns the prepared Hindmata extract (see README.md) into the two JSON files the app bundles.

Local frame: metres from 72.8418 E, 19.0078 N (UTM 43N), x east, z south, 1600 m square.
"""
import json, math, pickle, sys
import numpy as np
from scipy.ndimage import gaussian_filter
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union, substring

SRC, OUT = sys.argv[1], sys.argv[2]
H, N, CELL = 800, 80, 20
B, R, LU, P = pickle.load(open(f"{SRC}/p.pkl", "rb"))
ground = np.load(f"{SRC}/dtm.npy")
FRAME = box(-H, -H, H, H)
WIDTH = {"trunk": 11, "primary": 10, "secondary": 9, "tertiary": 9, "residential": 7,
         "unclassified": 7, "unknown": 5, "living_street": 5, "service": 4}
r1 = lambda v: round(float(v), 1)
line = lambda g, t=0.7: [[r1(x), r1(y)] for x, y, *_ in g.simplify(t).coords]

# --- roads -------------------------------------------------------------
def bridges(seg):
    """Spans [0..1] of a segment that are elevated."""
    spans = []
    for flag in seg.get("road_flags") or []:
        if "is_bridge" in flag["values"]:
            spans.append(flag["between"] or [0, 1])
    return spans

roads, decks, graph_lines = [], [], []
for s in R:
    if s["subtype"] != "road" or s["class"] not in WIDTH or s["g"].geom_type != "LineString":
        continue
    spans = sorted(bridges(s))
    cuts, at = [], 0.0
    for a, b in spans:
        if a > at: cuts.append((at, a, False))
        cuts.append((a, b, True)); at = b
    if at < 1: cuts.append((at, 1.0, False))
    for a, b, up in cuts:
        g = substring(s["g"], a, b, normalized=True)
        if g.geom_type != "LineString" or g.length < 0.5: continue
        if up:
            part = g.intersection(FRAME)
            for q in getattr(part, "geoms", [part]):
                if q.geom_type == "LineString" and q.length > 5:
                    decks.append({"w": WIDTH[s["class"]], "p": line(q), "n": s["n"]})
            continue
        graph_lines.append((s, a, b, g))
        part = g.intersection(FRAME)
        for q in getattr(part, "geoms", [part]):
            if q.geom_type == "LineString" and q.length > 1:
                roads.append({"c": s["class"], "w": WIDTH[s["class"]], "p": line(q), "n": s["n"] or ""})

rails = []
for s in R:
    if s["subtype"] == "rail" and s["class"] == "standard_gauge":
        part = s["g"].intersection(FRAME)
        rails += [line(q) for q in getattr(part, "geoms", [part]) if q.geom_type == "LineString" and q.length > 10]

# Routable street-level graph, cut at Overture connectors.
nodes, ids, edges = [], {}, []
def node(pt):
    key = (round(pt.x), round(pt.y))
    if key not in ids:
        ids[key] = len(nodes); nodes.append([r1(pt.x), r1(pt.y)])
    return ids[key]
for s, a, b, g in graph_lines:
    if s["class"] in ("service", "unknown"): continue
    stops = sorted({a, b, *[c["at"] for c in s["connectors"] or [] if a <= c["at"] <= b]})
    for u, v in zip(stops, stops[1:]):
        q = substring(s["g"], u, v, normalized=True)
        if q.geom_type != "LineString" or q.length < 1 or not FRAME.covers(q): continue
        i, j = node(Point(q.coords[0])), node(Point(q.coords[-1]))
        if i != j: edges.append([i, j, r1(q.length), line(q, 1.0), s["class"], s["n"] or ""])
# Keep the largest connected piece.
adj = {}
for i, j, *_ in edges: adj.setdefault(i, set()).add(j); adj.setdefault(j, set()).add(i)
best, seen = set(), set()
for start in adj:
    if start in seen: continue
    comp, stack = set(), [start]
    while stack:
        k = stack.pop()
        if k in comp: continue
        comp.add(k); stack += adj[k] - comp
    seen |= comp
    if len(comp) > len(best): best = comp
keep = {k: n for n, k in enumerate(sorted(best))}
nodes = [nodes[k] for k in sorted(best)]
edges = [[keep[e[0]], keep[e[1]], *e[2:]] for e in edges if e[0] in keep]

# --- buildings ----------------------------------------------------------
buildings, shapes = [], []
for b in B:
    for q in getattr(b["g"], "geoms", [b["g"]]):
        q = Polygon(q.exterior).simplify(0.8)
        if q.geom_type != "Polygon" or q.area < 18 or not FRAME.covers(q): continue
        h = max(b["h"], b["height"] or 0, (b["num_floors"] or 0) * 3)
        h = min(200, h if h > 2.5 else 3.5)
        shapes.append((q, h))
        ring = list(q.exterior.coords)[:-1]
        buildings.append([r1(h), *[r1(c) for pt in ring for c in pt]])

# --- cells -----------------------------------------------------------------
GREEN = {"park", "garden", "pitch", "playground", "recreation_ground", "grass", "cemetery"}
green = unary_union([l["g"].buffer(0) for l in LU if l["class"] in GREEN])
road_area = unary_union([LineString(r["p"]).buffer(r["w"] / 2) for r in roads if r["c"] not in ("service", "unknown")])
rail_area = unary_union([LineString(r).buffer(4) for r in rails])
tree = STRtree([q for q, _ in shapes])
shops = STRtree([p["g"] for p in P if p["g"].geom_type == "Point"])

# Hindmata's saucer: 30 m satellite elevation smooths it out, so deepen the bowl that the
# reports describe by up to 1 m. The low ground itself is in the source data.
X, Z = np.meshgrid(np.arange(N) * CELL - H + 10, np.arange(N) * CELL - H + 10)
along = [(20, -200), (-40, -60), (-60, 40), (-90, 130)]
dist = np.min([np.hypot(X - x, Z - z) for x, z in along], axis=0)
ground = ground - 1.0 * np.exp(-(dist / 95) ** 2)

surface, height, floor = [], [], []
for k in range(N * N):
    i, j = k % N, k // N
    c = box(i * CELL - H, j * CELL - H, (i + 1) * CELL - H, (j + 1) * CELL - H)
    a = c.area
    hits = tree.query(c)
    built = sum(shapes[n][0].intersection(c).area for n in hits)
    floors = sum(shapes[n][0].intersection(c).area * max(1, shapes[n][1] / 3.2) for n in hits)
    road = road_area.intersection(c).area / a
    if road > 0.3: s = "road"
    elif rail_area.intersection(c).area / a > 0.3: s = "rail"
    elif green.intersection(c).area / a > 0.5 and built / a < 0.3: s = "park"
    elif built / a < 0.08: s = "open"
    elif len(shops.query(c.buffer(10))) >= 3: s = "commercial"
    else: s = "residential"
    surface.append(s); floor.append(int(floors))
    height.append(round(float(ground[j, i]) - (0.2 if s == "road" else 0), 2))

codes = ["road", "commercial", "residential", "park", "open", "rail"]
json.dump({"surface": "".join(str(codes.index(s)) for s in surface), "height": height, "floorArea": floor,
           "graph": {"nodes": nodes, "edges": edges}}, open(f"{OUT}/ward.json", "w"), separators=(",", ":"))
greens = [line(Polygon(q.exterior).exterior) for q in getattr(green.intersection(FRAME), "geoms", [green]) if q.geom_type == "Polygon" and q.area > 60]
json.dump({"buildings": buildings, "roads": roads, "decks": decks, "rails": rails, "greens": greens},
          open(f"{OUT}/scene.json", "w"), separators=(",", ":"))
import collections, os
print(len(buildings), "buildings", len(roads), "roads", len(decks), "decks", len(rails), "rails", len(nodes), len(edges), "graph")
print(collections.Counter(surface), [os.path.getsize(f"{OUT}/{f}") for f in ("ward.json", "scene.json")])
print("decks", {d["n"] for d in decks}, sum(floor))
