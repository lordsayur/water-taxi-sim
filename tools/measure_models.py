"""Measure each exported GLB in glTF space (what three.js loads).

Writes client/models.manifest.json: for each model, its lowest point (`foot`),
highest point (`top`), the height of its walkable floor (`deck`), the ground
footprint of every stilt/pillar (`pillars`) and the straight run of its stair
(`stair`), all in model units on the glTF +Y axis. The game levels buildings
with `deck`, collides the boat with `pillars` (so it slips between stilts but
bumps a pillar), and docks the boat at a model's `stair`, whose run is where
passengers step on and off.

Run: python3 tools/measure_models.py
"""

import collections
import json
import math
import os
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "client", "assets", "models")

COMPONENT = {5126: "f", 5125: "I", 5123: "H", 5121: "B"}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path):
    data = open(path, "rb").read()
    off, chunks = 12, []
    while off < len(data):
        clen, ctype = struct.unpack("<II", data[off:off + 8])
        chunks.append((ctype, data[off + 8:off + 8 + clen]))
        off += 8 + clen
    js = json.loads(chunks[0][1])
    blob = chunks[1][1] if len(chunks) > 1 else b""

    def accessor(i):
        a = js["accessors"][i]
        bv = js["bufferViews"][a["bufferView"]]
        base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        fmt = COMPONENT[a["componentType"]]
        n = NCOMP[a["type"]]
        size = struct.calcsize("<" + fmt)
        stride = bv.get("byteStride") or size * n
        return [struct.unpack_from("<" + fmt * n, blob, base + k * stride) for k in range(a["count"])]

    # A glTF mesh's vertices are in mesh space; the node that references it
    # carries the placement. Compose each node's world matrix so a measurement is
    # in the model's own space, which is what the game positions around.
    def mat_mul(a, b):
        return [[sum(a[r][k] * b[k][c] for k in range(4)) for c in range(4)] for r in range(4)]

    def node_matrix(node):
        if "matrix" in node:
            m = node["matrix"]
            return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
        t = node.get("translation", [0, 0, 0])
        q = node.get("rotation", [0, 0, 0, 1])
        s = node.get("scale", [1, 1, 1])
        x, y, z, w = q
        rot = [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
        m = [
            [rot[r][0] * s[0], rot[r][1] * s[1], rot[r][2] * s[2], t[r]]
            for r in range(3)
        ]
        m.append([0.0, 0.0, 0.0, 1.0])
        return m

    def apply(m, p):
        return tuple(m[r][0] * p[0] + m[r][1] * p[1] + m[r][2] * p[2] + m[r][3] for r in range(3))

    # world matrix per node index, walking the scene graph from its roots
    nodes = js.get("nodes", [])
    world = {}
    stack = [(i, None if False else [
        [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1],
    ]) for i in js.get("scenes", [{}])[js.get("scene", 0)].get("nodes", [])]
    while stack:
        i, parent = stack.pop()
        m = mat_mul(parent, node_matrix(nodes[i])) if i not in world else world[i]
        world[i] = m
        for c in nodes[i].get("children", []):
            stack.append((c, m))

    tris = []
    for i, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        m = world.get(i)
        if m is None:
            continue
        for prim in js["meshes"][node["mesh"]]["primitives"]:
            pos = accessor(prim["attributes"]["POSITION"])
            idx = accessor(prim["indices"]) if "indices" in prim else [(k,) for k in range(len(pos))]
            for k in range(0, len(idx) - 2, 3):
                tris.append(
                    tuple(apply(m, pos[idx[k + j][0]]) for j in range(3))
                )
    return tris


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def length(a):
    return (a[0] ** 2 + a[1] ** 2 + a[2] ** 2) ** 0.5


def measure(path):
    tris = read_glb(path)
    ys = [p[1] for t in tris for p in t]
    foot, top = min(ys), max(ys)
    # Up-facing horizontal area per 0.25 m band; the floor is the lowest band that
    # carries a substantial share of the total, i.e. the first big platform above
    # the stilts (roofs sit higher, so they are never picked).
    area = collections.Counter()
    for a, b, c in tris:
        n = cross(sub(b, a), sub(c, a))
        if n[1] < 0 or length(n) == 0:
            continue
        up = n[1] / length(n)
        if up < 0.85:
            continue
        area[round((a[1] + b[1] + c[1]) / 3 / 0.25) * 0.25] += length(n) / 2
    deck = None
    if area:
        amax = max(area.values())
        # The walkable floor is the lowest substantial horizontal platform above
        # the stilts -- NOT the largest band. An overhanging roof is often bigger
        # than the floor, so picking the largest band raises the floor and sinks
        # the model. Small stair treads land well under 4% of the biggest band.
        for y in sorted(area):
            if y > foot + 1.0 and area[y] >= 0.04 * amax:
                deck = y
                break
    xs = [p[0] for t in tris for p in t]
    zs = [p[2] for t in tris for p in t]
    return {
        "foot": round(foot, 3),
        "top": round(top, 3),
        "deck": deck,
        "min": [round(min(xs), 3), round(foot, 3), round(min(zs), 3)],
        "max": [round(max(xs), 3), round(top, 3), round(max(zs), 3)],
        "pillars": pillars(tris, foot, deck if deck is not None else top),
        "stair": stair(tris, deck if deck is not None else top),
    }


def cluster_xz(points, cell=1.0):
    """Union-find grid clustering of points in the x/z plane."""
    grid = collections.defaultdict(list)
    for p in points:
        grid[(round(p[0] / cell), round(p[2] / cell))].append(p)
    parent = {k: k for k in grid}

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for (gx, gz) in grid:
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                other = (gx + dx, gz + dz)
                if other in parent:
                    ra, rb = find((gx, gz)), find(other)
                    if ra != rb:
                        parent[ra] = rb
    groups = collections.defaultdict(list)
    for k, v in grid.items():
        groups[find(k)] += v
    return list(groups.values())


def pillars(tris, foot, deck):
    """Ground footprints of the stilts: narrow columns of geometry that run from
    the model's foot up toward the deck, with deck geometry directly above.

    The boat collides with these, so it slips between them but bumps a pillar.
    Stairs (which rise over a long run) and open water are not pillars.
    """
    verts = [p for t in tris for p in t]
    tops = [p for p in verts if p[1] > deck - 1.0]
    bottom = [p for p in verts if abs(p[1] - foot) < 1.0]
    out = []
    for ps in cluster_xz(bottom, 1.0):
        xs = [p[0] for p in ps]
        zs = [p[2] for p in ps]
        radius = max(max(xs) - min(xs), max(zs) - min(zs)) / 2
        if radius > 0.9:  # a solid base or merged clump, not a single stilt
            continue
        cx = (min(xs) + max(xs)) / 2
        cz = (min(zs) + max(zs)) / 2
        if any(abs(p[0] - cx) < 1.2 and abs(p[2] - cz) < 1.2 for p in tops):
            out.append({"x": round(cx, 2), "z": round(cz, 2), "r": round(min(radius + 0.25, 0.6), 2)})
    return out


def stair(tris, deck):
    """A building's external stair as one simple inclined rectangle: its plan
    footprint and the model height at each end, or None when it has no run.

    The boat ties up at the low (waterline) end, where passengers load and
    unload, so the game needs only the run's two ends and its width. The
    rectangle is not fitted precisely to the steps -- it is the run's bounding
    incline, which is enough for a collider and a walk path.
    """
    foot = min(p[1] for t in tris for p in t)
    low_y, high_y = foot + 1.0, deck - 0.5
    treads = []
    for a, b, c in tris:
        n = cross(sub(b, a), sub(c, a))
        if length(n) == 0 or n[1] / length(n) < 0.85:
            continue
        cy = (a[1] + b[1] + c[1]) / 3
        if low_y < cy < high_y:
            treads.append(((a[0] + b[0] + c[0]) / 3, cy, (a[2] + b[2] + c[2]) / 3))
    if len(treads) < 4:
        return None
    xs = [t[0] for t in treads]
    zs = [t[2] for t in treads]
    along_z = (max(zs) - min(zs)) >= (max(xs) - min(xs))
    axis = 2 if along_z else 0
    treads.sort(key=lambda t: t[axis])
    low, high = treads[:2], treads[-2:]
    # Orient the run by height: the first treads are the deck end when they climb.
    if sum(t[1] for t in low) > sum(t[1] for t in high):
        low, high = high, low
    lx, ly, lz = (sum(t[0] for t in low) / 2, sum(t[1] for t in low) / 2, sum(t[2] for t in low) / 2)
    hx, hy, hz = (sum(t[0] for t in high) / 2, sum(t[1] for t in high) / 2, sum(t[2] for t in high) / 2)
    width = (max(xs) - min(xs)) if along_z else (max(zs) - min(zs))
    return {
        "yaw": round(math.degrees(math.atan2(hx - lx, hz - lz)), 1),
        "lo": [round(lx, 2), round(lz, 2)],
        "hi": [round(hx, 2), round(hz, 2)],
        "loY": round(ly, 2),
        "hiY": round(hy, 2),
        "width": round(width, 2),
    }


def main():
    out = {}
    for f in sorted(os.listdir(MODELS)):
        if not f.endswith(".glb"):
            continue
        out[f[:-4]] = measure(os.path.join(MODELS, f))
    dest = os.path.join(ROOT, "client", "models.manifest.json")
    with open(dest, "w") as fh:
        json.dump(out, fh, indent=2, sort_keys=True)
        fh.write("\n")
    for name, m in out.items():
        print(f"{name:16s} foot={m['foot']:7.2f} top={m['top']:7.2f} deck={m['deck']}")


if __name__ == "__main__":
    main()
