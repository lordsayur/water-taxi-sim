"""Rebuild the four village organisms from tools/village_layout.json.

Run:  blender --background --factory-startup --python tools/apply_village_layout.py [-- --save]

Dry run by default (builds everything in memory, prints counts, saves nothing);
`--save` backs the organisms up to ~/Projects/water-taxi-backups/<date>-lanes/ and
writes them. The JSON comes from `node --import tsx tools/design_villages.ts`.

Per village this: removes every BRIDGE_* walkway piece (and the flyover), re-creates
the flat pieces and the humpback arches the layout asks for, moves and turns the
houses and (village 3) the Tambings, and rewrites each house's legacy `path` prop.
Pieces are copies of an existing piece's empty + meshes, so they keep the linked atom
meshes (atomic design). Re-export afterwards: `npm run assets:world assets:scenes`.
"""

import bpy
import datetime
import json
import math
import os
import re
import shutil
import sys
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from relink_tiers import base_name, linked_meshes  # noqa: E402

SAVE = "--save" in sys.argv
ORG = os.path.join(ROOT, "assets", "blender", "organisms", "village_{}.blend")
SCENE = os.path.join(ROOT, "assets", "blender", "templates", "game_scene.blend")
ARCH = os.path.join(ROOT, "assets", "blender", "molecules", "arch_bridge.blend")
BAK = os.path.expanduser(f"~/Projects/water-taxi-backups/{datetime.date.today()}-lanes")
PREFAB_SCALE = 0.85
layout = {v["v"]: v for v in json.load(open(os.path.join(ROOT, "tools", "village_layout.json")))["villages"]}
bpy.context.preferences.filepaths.save_version = 0


def xy(o):
    return Vector((o.location.x, o.location.y))


def set_matrix(o, m):
    """Assign a matrix as loc/rot/scale (assigning matrix_basis is unreliable on library objects)."""
    loc, rot, sc = m.decompose()
    o.location = loc
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = rot
    o.scale = sc


# 1. Arch molecule parts (transform + atom base name), read before any organism opens.
bpy.ops.wm.open_mainfile(filepath=ARCH)
arch_parts = [
    (base_name(o.name), o.matrix_basis.copy())
    for o in bpy.data.collections["visual"].objects
    if o.type == "MESH"
]
assert len(arch_parts) == 16, len(arch_parts)

# 2. Each organism's offset in the template.
bpy.ops.wm.open_mainfile(filepath=SCENE)
to_org = {}
for v in layout:
    M = bpy.data.objects[f"Organism_Village{v}"].matrix_world.copy()
    _, q, s = M.decompose()
    assert q.angle < 1e-6 and max(abs(c - 1) for c in s) < 1e-6, (v, q, s)  # a pure translation
    to_org[v] = M.inverted()


def org_xy(v, x, z):
    """World (three x, z) -> organism-space Blender (x, y)."""
    p = to_org[v] @ Vector((x, -z, 0))
    return p.x, p.y


def parts_of(b, meshes, cen):
    """The ramp and two pillars of flat piece `b` (tight local offsets)."""
    inv = b.matrix_basis.inverted()
    got = {"ramp": [], "pa": [], "pb": []}
    for o in meshes:
        lc = inv @ cen[o]
        if abs(lc.x) > 0.2:
            continue
        if o.name.startswith("pier_ramp") and abs(lc.y) < 0.2:
            got["ramp"].append(o)
        elif o.name.startswith("pier_pillar_a") and abs(lc.y - 1.27) < 0.2:
            got["pa"].append(o)
        elif o.name.startswith("pier_pillar_b") and abs(lc.y + 1.27) < 0.2:
            got["pb"].append(o)
    assert all(len(x) == 1 for x in got.values()), (b.name, {k: [o.name for o in x] for k, x in got.items()})
    return [got["ramp"][0], got["pa"][0], got["pb"][0]]


def nearest_mesh(meshes, cen, at, prefix_ok):
    """The house/Tambing mesh centred on `at`: clearly the closest, nothing else near."""
    cand = sorted(((xy_len(cen[o], at), o) for o in meshes if prefix_ok(o.name)), key=lambda t: t[0])
    assert cand[0][0] < 3 and (len(cand) < 2 or cand[1][0] > 5), [(round(d, 2), o.name) for d, o in cand[:3]]
    return cand[0][1]


def xy_len(c, at):
    return (Vector((c.x, c.y)) - Vector((at.x, at.y))).length


for v, plan in sorted(layout.items()):
    bpy.ops.wm.open_mainfile(filepath=ORG.format(v))
    atoms = linked_meshes()
    bpy.context.view_layer.update()
    org = bpy.data.collections[f"Organism_Village{v}"]
    sem = next(c for c in org.children if c.name.startswith("semantics"))
    vis = next(c for c in org.children if c.name.startswith("visual"))
    meshes = [o for o in vis.objects if o.type == "MESH"]
    cen = {o: sum((o.matrix_basis @ Vector(c) for c in o.bound_box), Vector()) / 8 for o in meshes}
    by = lambda kind: sorted((o for o in sem.objects if re.fullmatch(rf"{kind}_{v}_\d+", o.name)), key=lambda o: int(o.name.rsplit("_", 1)[1]))  # noqa: E731
    bridges, flyovers, houses, docks = by("BRIDGE"), by("FLYOVER"), by("BUILDING"), by("DOCK")

    # Resolve everything before touching anything.
    dead = []
    for b in bridges:
        dead += parts_of(b, meshes, cen)
    assert len({o.name for o in dead}) == len(dead)
    left = [o for o in meshes if o.name.startswith("pier_") and o not in dead]
    for o in left:  # what is left of the pier family must be the flyover's
        assert flyovers and any((xy_len(cen[o], f.location)) < 25 for f in flyovers), (o.name, tuple(cen[o]))
    assert len(houses) == len(plan["houses"]) and len(docks) == len(plan["docks"]), (v, len(houses), len(docks))
    jobs = []
    for h, want in zip(houses, plan["houses"]):
        assert h["model"] == want["model"], (h.name, h["model"], want["model"])
        jobs.append((h, nearest_mesh(meshes, cen, h.location, lambda n: not n.startswith("pier_") and not n.startswith("Tambing")), want))
    djobs = [(d, nearest_mesh(meshes, cen, d.location, lambda n: n.startswith("Tambing")), want) for d, want in zip(docks, plan["docks"])]
    assert len({id(j[1]) for j in jobs + djobs}) == len(jobs) + len(djobs)

    # Template: copies of a flat piece's empty and meshes (not linked to any collection).
    tpl = bridges[0]
    tpl_parts = parts_of(tpl, meshes, cen)
    _, _, tsc = tpl.matrix_basis.decompose()
    assert max(abs(c - 1) for c in tsc) < 1e-6, tsc
    assert abs(tpl_parts[0].scale.x - PREFAB_SCALE) < 1e-3, tuple(tpl_parts[0].scale)
    inv_tpl = tpl.matrix_basis.inverted()
    tpl_rel = [inv_tpl @ o.matrix_basis for o in tpl_parts]
    tpl_data = [o.data for o in tpl_parts]
    # Organism parts carry the levelling that puts a deck at DECK_Y (2.5 m): the bridge's
    # pillars (molecule z = 0) show it as their z offset. The arch has the same deck height.
    lift = tpl_rel[1].translation.z
    assert abs(lift - (2.5 - 10.05 * PREFAB_SCALE)) < 0.01, lift
    tpl_empty = tpl.copy()
    tpl_empty.name = "TPL_EMPTY"
    z0 = tpl.location.z

    # Remove the old walkways and the flyover.
    for o in dead + left:
        bpy.data.objects.remove(o, do_unlink=True)
    for o in bridges + flyovers:
        bpy.data.objects.remove(o, do_unlink=True)

    # New flat pieces, then arches.
    counter = {"pier_ramp": 0, "pier_pillar_a": 0, "pier_pillar_b": 0, "pier_rail": 0, "pier_shield": 0}

    def make_part(kind, data, matrix):
        counter[kind] += 1
        name = f"{kind}_{900 + counter[kind]}"
        o = bpy.data.objects.new(name, data)
        assert o.name == name, o.name
        vis.objects.link(o)
        set_matrix(o, matrix)

    def make_empty(i, x, z, yaw, model):
        e = tpl_empty.copy()
        e.name = f"BRIDGE_{v}_{i}"
        assert e.name == f"BRIDGE_{v}_{i}", e.name
        sem.objects.link(e)
        ox, oy = org_xy(v, x, z)
        e.location = (ox, oy, z0)
        e.rotation_euler = (0.0, 0.0, math.radians(yaw))
        e["model"] = model
        return Matrix.Translation(e.location) @ Matrix.Rotation(math.radians(yaw), 4, "Z")

    n = 0
    for f in plan["flats"]:
        Mn = make_empty(n, f["x"], f["z"], f["yaw"], "bridge")
        for kind, data, rel in zip(("pier_ramp", "pier_pillar_a", "pier_pillar_b"), tpl_data, tpl_rel):
            make_part(kind, data, Mn @ rel)
        n += 1
    for a in plan["arches"]:
        Mn = make_empty(n, a["x"], a["z"], a["yaw"], "arch_bridge")
        for base, m in arch_parts:
            make_part(base, atoms[base], Mn @ Matrix.Translation((0, 0, lift)) @ Matrix.Scale(PREFAB_SCALE, 4) @ m)
        n += 1
    bpy.data.objects.remove(tpl_empty, do_unlink=True)

    # Move and turn houses, and (village 3) the Tambings: empty and mesh by the same delta.
    def move(empty, mesh, x, z, yaw):
        old = empty.matrix_basis.copy()
        ox, oy = org_xy(v, x, z)
        empty.location = (ox, oy, empty.location.z)
        empty.rotation_euler = (empty.rotation_euler.x, empty.rotation_euler.y, math.radians(yaw))
        set_matrix(mesh, empty.matrix_basis @ old.inverted() @ mesh.matrix_basis)

    for h, mesh, want in jobs:
        move(h, mesh, want["x"], want["z"], want["yaw"])
    for d, mesh, want in djobs:
        move(d, mesh, want["x"], want["z"], want["yaw"])

    # Legacy walk props: the house, then its nearest Tambing (the real walk is derived).
    for h, _, want in jobs:
        dock = min(plan["docks"], key=lambda d: math.hypot(d["x"] - want["x"], d["z"] - want["z"]))
        px, py = org_xy(v, want["x"], want["z"])
        dx, dy = org_xy(v, dock["x"], dock["z"])
        h["path"] = json.dumps([[round(px, 4), round(-py, 4)], [round(dx, 4), round(-dy, 4)]])

    names = [o.name for o in sem.objects]
    assert not [x for x in names if re.search(r"\.\d+$", x)], names  # a .001 suffix drops out of the export
    print(f"V{v}: bridges {len(bridges)} -> {len(plan['flats'])} flat + {len(plan['arches'])} arch; flyover x{len(flyovers)} removed; "
          f"{len(jobs)} houses, {len(djobs)} docks placed; meshes {len(meshes)} -> {sum(1 for o in vis.objects if o.type == 'MESH')}", flush=True)
    if SAVE:
        os.makedirs(BAK, exist_ok=True)
        dst = f"{BAK}/village_{v}.blend"
        if not os.path.exists(dst):  # a re-run must not overwrite the original backup
            shutil.copy2(ORG.format(v), dst)
        bpy.ops.file.make_paths_relative()
        bpy.ops.wm.save_mainfile(filepath=ORG.format(v))
        print(f"SAVED village_{v}.blend (backup in {BAK})", flush=True)

print("DONE", "saved" if SAVE else "dry run (nothing written; pass -- --save)")
