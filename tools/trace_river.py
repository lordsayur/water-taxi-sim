"""Trace the real Brunei River round Kampong Ayer from OpenStreetMap into shared/river.json.

Run (any Python with shapely):  python3 tools/trace_river.py [water.json]

The river's outline is (c) OpenStreetMap contributors, ODbL. Asks Overpass for it unless given a file with its answer.
Metres east and north of 4.8800 N, 114.9430 E become the game's axes: the city faces +x (south) and downstream is -z (east).
Scale is 0.42 round Kampong Ayer and the city, as shared/city.ts was laid out by, and a little less far upriver, down the
long strand of Setia and past the bridge (`game` below), where there is less to see. The city's own front is squared up.
"""

import json
import math
import os
import sys
import urllib.parse
import urllib.request

from shapely.geometry import LineString, Polygon, box
from shapely.ops import polygonize, transform, unary_union

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shared", "river.json")
BOX = "4.815,114.890,4.915,115.000"
QUERY = f'[out:json][timeout:120];(way["natural"="water"]({BOX});relation["natural"="water"]({BOX}););out geom;'
LAT0, LON0 = 4.8800, 114.9430
CANALS = {8755103, 8755104, 8755112}  # the Kianggeh and the Kedayan are cut by shared/city.ts


def metres(p):
    return (p["lon"] - LON0) * 111320 * math.cos(math.radians(LAT0)), (p["lat"] - LAT0) * 110574


def game(e, n):
    x = 7 - 0.42 * n if n >= -450 else 196 + 0.30 * (-450 - n)
    z = -26 - 0.42 * e if -1300 <= e <= 850 else (-383 - 0.36 * (e - 850) if e > 850 else 520 + 0.36 * (-1300 - e))
    return x, z


def water():
    if len(sys.argv) > 1:
        return json.load(open(sys.argv[1]))["elements"]
    req = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": QUERY}).encode(), {"User-Agent": "python"})
    return json.load(urllib.request.urlopen(req, timeout=180))["elements"]


def shape(e):
    if e["type"] == "way":
        return Polygon([metres(p) for p in e["geometry"]]).buffer(0) if len(e["geometry"]) > 3 else Polygon()
    rings = {r: [LineString([metres(p) for p in m["geometry"]]) for m in e["members"] if (m["role"] or "outer") == r and "geometry" in m] for r in ("outer", "inner")}
    return unary_union(list(polygonize(unary_union(rings["outer"])))).difference(unary_union(list(polygonize(unary_union(rings["inner"])))))


def main():
    seen = unary_union([shape(e).buffer(1.5) for e in water() if e["id"] not in CANALS])
    seen = seen.intersection(box(-3000, -4300, 3300, 1400))
    river = max(seen.geoms, key=lambda g: g.area) if hasattr(seen, "geoms") else seen
    dense = river.segmentize(20)
    r = transform(lambda e, n: tuple(zip(*(game(a, b) for a, b in zip(e, n)))), dense).buffer(0)
    # The city's straight front and the ground behind it, as shared/islands.ts has them (QUAY).
    r = r.union(box(-300, -200, -240, 300)).difference(box(-900, -200, -300, 300))
    r = r.buffer(-5).buffer(9).buffer(-4).simplify(1.2)
    r = max(r.geoms, key=lambda g: g.area) if hasattr(r, "geoms") else r
    ring = lambda c: [[round(x, 1), round(z, 1)] for x, z in list(c.coords)[:-1]]  # noqa: E731
    isles = [ring(i) for i in r.interiors if Polygon(i).area > 5000]
    json.dump({"bank": ring(r.exterior), "isles": isles}, open(OUT, "w"), separators=(",", ":"))
    print(f"{OUT}: {len(r.exterior.coords)} points, {len(isles)} islands, bounds {[round(b) for b in r.bounds]}")


if __name__ == "__main__":
    main()
