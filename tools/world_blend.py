"""Build the village organism .blend from the bootstrapped layout (one-shot).

Run:  blender --background --factory-startup --python tools/world_blend.py

After the generators are retired, village.blend is the source of truth: authors
move its DOCK/BUILDING/BRIDGE/FLYOVER empties (and the linked atom/molecule
instances) in Blender. tools/export_world.py reads those empties back to emit
client/village.manifest.json and village.glb. This script only bootstraps that
file from the captured layout (assets/blender/world/village.layout.json) once.

Each semantic object is an empty named by kind and index, carrying custom props
(`model`, `yaw`, `berth`, `path`) so export_world.py can read placement without
parsing the visual geometry.
"""

import bpy
import json
import math
import mathutils
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# The raw atom .blend materials are Ravenfield's (bare Diffuse BSDF, Windows
# texture paths), which the glTF exporter drops. Reuse the model exporter's
# fixup so the baked organism renders with the same colours the atoms do.
from export_models import build_texmap, relink_and_convert  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORLD = os.path.join(ROOT, "assets", "blender", "world")
ATOMS = os.path.join(ROOT, "assets", "blender", "atoms")
MOLS = os.path.join(ROOT, "assets", "blender", "molecules")
LAYOUT = os.path.join(WORLD, "village.layout.json")
MODELS_MANIFEST = os.path.join(ROOT, "client", "models.manifest.json")
OUT = os.path.join(WORLD, "village.blend")

PREFAB_SCALE = 0.85
DECK_Y = 2.5

# Atom/molecule source .blend per model name.
SOURCES = {
    "tambing": (ATOMS, "Tambing.blend", "Tambing"),
    "bridge": (MOLS, "bridge.blend", None),
    "flyover_bridge": (MOLS, "flyover_bridge.blend", None),
}
for h in "abcdefgh":
    SOURCES[f"house_{h}"] = (ATOMS, f"House {h.upper()}.blend", f"House {h.upper()}")
SOURCES.update({
    "pondok": (ATOMS, "Pondok.blend", "Pondok"),
    "restaurant": (ATOMS, "Restaurant.blend", "restaurant"),
    "school": (ATOMS, "School.blend", "School"),
    "tower": (ATOMS, "Tower.blend", "Tower"),
    "billboard": (ATOMS, "Billboard.blend", "Cube"),
})


def three_to_blender(v):
    return (v[0], -v[2], v[1])


def place_matrix(x, z, yaw_deg, m):
    """The transform placePrefab applies, in Blender space (Z-up). Mirrors
    client/prefabs.ts: uniform scale, yaw about +Y, recentre on measured bounds,
    floor raised to DECK_Y."""
    cx = (m["min"][0] + m["max"][0]) / 2
    cz = (m["min"][2] + m["max"][2]) / 2
    floor = m.get("deck") if m.get("deck") is not None else m["foot"]
    y = DECK_Y - floor * PREFAB_SCALE
    yaw = math.radians(yaw_deg)
    cos, sin = math.cos(yaw), math.sin(yaw)
    # three.js world position, then to Blender.
    wx = x - (cx * cos + cz * sin) * PREFAB_SCALE
    wz = z - (-cx * sin + cz * cos) * PREFAB_SCALE
    b = three_to_blender((wx, y, wz))
    loc = mathutils.Matrix.Translation(b)
    # three.js yaw about +Y maps to Blender rotation about +Z by +yaw (verified:
    # Rz(+yaw) then export_yup equals three's R_y(yaw)).
    rot = mathutils.Matrix.Rotation(yaw, 4, "Z")
    scale = mathutils.Matrix.Diagonal((PREFAB_SCALE, PREFAB_SCALE, PREFAB_SCALE, 1.0))
    return loc @ rot @ scale


def is_collision(name):
    """The `_Col` suffix convention: a collision proxy, never rendered. The world
    manifest supplies collision, so these must not become visual instances."""
    return "_col" in name.lower().replace(" ", "_")


def group_bounds(objs):
    # Use matrix_basis, not matrix_world: a freshly appended object's evaluated
    # world matrix is not recomputed in background mode, so matrix_world reads
    # as the identity and the bounds would collapse to the origin.
    mn = [1e9] * 3
    mx = [-1e9] * 3
    for o in objs:
        for v in o.data.vertices:
            w = o.matrix_basis @ v.co
            for i in range(3):
                mn[i] = min(mn[i], w[i]); mx[i] = max(mx[i], w[i])
    return mn, mx


def link_source(name, coll):
    """Append a model's visual meshes once and recentre the group to a
    bottom-centre origin, exactly as tools/export_models.py does. The raw atom
    .blend keeps its authored origin, so without this `place_matrix`'s
    manifest-centre recentre would offset every instance from its collider."""
    folder, fname, _ = SOURCES[name]
    path = os.path.join(folder, fname)
    with bpy.data.libraries.load(path, link=False) as (df, dt):
        dt.objects = [n for n in df.objects if n not in ("WATER_PLANE",)]
    out = []
    for o in dt.objects:
        if o is None or o.type != "MESH":
            continue
        if o.name.startswith("WATER_PLANE") or is_collision(o.name):
            continue
        coll.objects.link(o)
        out.append(o)
    bpy.context.view_layer.update()
    if out:
        mn, mx = group_bounds(out)
        T = mathutils.Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2]))
        for o in out:
            # Compose matrix_basis (local), which is reliable for a freshly
            # appended object; assigning matrix_world can be dropped when the
            # object is not yet evaluated, collapsing every clone to one spot.
            o.matrix_basis = T @ o.matrix_basis
        bpy.context.view_layer.update()
    return out


def add_empty(coll, name, props, matrix=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "ARROWS"
    for k, v in props.items():
        e[k] = v
    coll.objects.link(e)
    if matrix is not None:
        e.matrix_world = matrix
    return e


def main():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)

    layout = json.load(open(LAYOUT))
    models = json.load(open(MODELS_MANIFEST))

    root = bpy.context.scene.collection
    sem = bpy.data.collections.new("semantics")
    root.children.link(sem)
    vis = bpy.data.collections.new("visual")
    root.children.link(vis)
    ref = bpy.data.collections.new("ref")
    root.children.link(ref)

    # Load each needed atom/molecule source once, reuse for every instance.
    cache = {}

    def instance(name, x, z, yaw_deg):
        m = models.get(name)
        if m is None:
            return
        if name not in cache:
            cache[name] = link_source(name, vis)
        mat = place_matrix(x, z, yaw_deg, m)
        for o in cache[name]:
            clone = o.copy(); clone.data = o.data
            vis.objects.link(clone)
            # Decompose into loc/rot/scale: assigning a matrix to a freshly
            # appended object does not recompute its evaluated world matrix in
            # background mode, so every clone would export at the origin. Plain
            # transform properties always compose.
            loc, rot, scl = (mat @ o.matrix_basis).decompose()
            clone.location = loc
            clone.rotation_mode = "QUATERNION"
            clone.rotation_quaternion = rot
            clone.scale = scl
        # The source copies are unlinked after use (handled below).
        for o in cache[name]:
            for c in list(o.users_collection):
                c.objects.unlink(o)

    for vi, v in enumerate(layout["villages"]):
        for i, d in enumerate(v["docks"]):
            add_empty(sem, f"DOCK_{vi}_{i}", {
                "name": d["name"], "x": d["x"], "z": d["z"], "yaw": d["yaw"],
                "berth": d["berth"], "village": vi,
            })
            instance("tambing", d["x"], d["z"], d["yaw"])
        for i, b in enumerate(v["buildings"]):
            add_empty(sem, f"BUILDING_{vi}_{i}", {
                "model": b["name"], "x": b["x"], "z": b["z"], "yaw": b["yaw"],
                "path": json.dumps(b["path"]), "village": vi,
            })
            instance(b["name"], b["x"], b["z"], b["yaw"])
        idx = 0
        for s in v["segments"]:
            dx = s["to"][0] - s["from"][0]
            dz = s["to"][1] - s["from"][1]
            dist = math.hypot(dx, dz)
            if dist < 1e-3:
                continue
            yaw = math.degrees(math.atan2(dx, dz))
            count = max(1, round(dist / layout["bridgeSpan"]))
            for k in range(count):
                f = (k + 0.5) / count
                bx = s["from"][0] + dx * f
                bz = s["from"][1] + dz * f
                add_empty(sem, f"BRIDGE_{vi}_{idx}", {"model": "bridge", "x": bx, "z": bz, "yaw": yaw, "village": vi})
                instance("bridge", bx, bz, yaw)
                idx += 1
        for i, s in enumerate(v["flyovers"]):
            dx = s["to"][0] - s["from"][0]
            dz = s["to"][1] - s["from"][1]
            if math.hypot(dx, dz) < 1e-3:
                continue
            yaw = math.degrees(math.atan2(dx, dz))
            mx = (s["from"][0] + s["to"][0]) / 2
            mz = (s["from"][1] + s["to"][1]) / 2
            add_empty(sem, f"FLYOVER_{vi}_{i}", {"model": "flyover_bridge", "x": mx, "z": mz, "yaw": yaw, "village": vi})
            instance("flyover_bridge", mx, mz, yaw)

    mesh = bpy.data.meshes.new("WATER_PLANE")
    mesh.from_pydata([(-1000, -1000, 0), (1000, -1000, 0), (1000, 1000, 0), (-1000, 1000, 0)], [], [(0, 1, 2, 3)])
    mesh.update()
    water = bpy.data.objects.new("WATER_PLANE", mesh)
    water.display_type = "WIRE"; water.hide_render = True
    ref.objects.link(water)

    # Rebuild every material as a Principled BSDF with a resolved texture or
    # palette colour, exactly as the atom exporter does. Without this the baked
    # organism keeps Ravenfield's dropped Diffuse materials and renders white.
    relink_and_convert(build_texmap())

    bpy.ops.wm.save_as_mainfile(filepath=OUT)
    print(f"wrote {OUT}: {len(sem.objects)} semantic objects, {len(vis.objects)} visual instances", flush=True)


if __name__ == "__main__":
    main()
