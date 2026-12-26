"""Build the four village organisms from tools/village_layout.json.

Run:  blender --background --factory-startup --python tools/build_villages.py [-- 4 5]
(village numbers after `--` rebuild only those)

The JSON comes from `node --import tsx tools/design_villages.ts`. Each
assets/blender/organisms/village_<i>.blend is written from scratch: one mesh object per
placed thing, its mesh data File->Linked from the atom or molecule (so editing an atom
still shows through everywhere), plus the DOCK_/BUILDING_/BRIDGE_/MOORED_ empties that
tools/export_world.py turns into the collision and gameplay manifest. The game-scene
template links these files by collection name, and one it lacks is added to it.

Afterwards: `npm run assets:world assets:scenes`.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_kampong import KIT  # noqa: E402
from kampong_kit import DECK, SCALE, WATER, matrix  # noqa: E402

ORG = os.path.join(ROOT, "assets", "blender", "organisms")
SCENE = os.path.join(ROOT, "assets", "blender", "templates", "game_scene.blend")
LAYOUT = json.load(open(os.path.join(ROOT, "tools", "village_layout.json")))["villages"]
LIFT = -WATER - DECK * SCALE  # model foot -> world height, so every deck sits at DECK_Y


def offsets():
    """Each organism's translation in the game-scene template."""
    bpy.ops.wm.open_mainfile(filepath=SCENE)
    objs = bpy.data.objects
    return {v["v"]: o.matrix_world.translation.copy() if (o := objs.get(f"Organism_Village{v['v']}")) else Vector() for v in LAYOUT}


def add_to_scene():
    """Instance any village the game-scene template does not have yet."""
    bpy.ops.wm.open_mainfile(filepath=SCENE)
    names = [f"Organism_Village{v['v']}" for v in LAYOUT]
    missing = [n for n in names if n not in bpy.data.objects]
    if not missing:
        return
    home = bpy.data.objects[names[0]].users_collection[0]
    for n in missing:
        path = os.path.join(ORG, f"village_{n[len('Organism_Village'):]}.blend")
        with bpy.data.libraries.load(path, link=True) as (_, dt):
            dt.collections = [n]
        e = bpy.data.objects.new(n, None)
        e.instance_type = "COLLECTION"
        e.instance_collection = dt.collections[0]
        home.objects.link(e)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_mainfile(filepath=SCENE)
    print("added to the scene:", *missing, flush=True)


def build(plan, off):
    v = plan["v"]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    meshes = {}

    def mesh(name):
        if name not in meshes:
            _, blend, obj, _, folder, _ = KIT[name]
            with bpy.data.libraries.load(os.path.join(folder, blend), link=True) as (_, dt):
                dt.objects = [obj]
            meshes[name] = (dt.objects[0].data, obj)
        return meshes[name]

    root = bpy.data.collections.new(f"Organism_Village{v}")
    bpy.context.scene.collection.children.link(root)
    sem, vis = bpy.data.collections.new("semantics"), bpy.data.collections.new("visual")
    root.children.link(sem)
    root.children.link(vis)

    # World (three.js x, z) -> this organism's Blender space.
    xy = lambda x, z: (x - off.x, -z - off.y)  # noqa: E731

    def put(name, m):
        data, obj = mesh(name)
        o = bpy.data.objects.new(obj, data)
        vis.objects.link(o)
        o.matrix_world = m

    def place(name, p, z=LIFT, stretch=1.0):
        x, y = xy(p["x"], p["z"])
        put(name, matrix(x, y, z, math.radians(p["yaw"])) @ Matrix.Diagonal((1, stretch, 1, 1)))

    def empty(kind, i, p, **props):
        e = bpy.data.objects.new(f"{kind}_{v}_{i}", None)
        sem.objects.link(e)
        e.location = (*xy(p["x"], p["z"]), 0)
        e.rotation_euler = (0, 0, math.radians(p["yaw"]))
        e["village"] = v
        for k, val in props.items():
            e[k] = val

    for i, d in enumerate(plan["docks"]):
        empty("DOCK", i, d, name=d["name"], berth=[float(b) for b in d["berth"]])
        place("tambing", d)
    for i, h in enumerate(plan["houses"]):
        dock = min(plan["docks"], key=lambda d: math.hypot(d["x"] - h["x"], d["z"] - h["z"]))
        # Legacy walk prop, organism space: the game derives the real walk (villageLayouts).
        path = [[round(c, 4) for c in (p[0], -p[1])] for p in (xy(h["x"], h["z"]), xy(dock["x"], dock["z"]))]
        empty("BUILDING", i, h, model=h["model"], path=json.dumps(path))
        place(h["model"], h)
    n = 0
    for model, items in (("bridge", plan["flats"]), ("gangway", plan["gangways"]), (None, plan["arches"])):
        for p in items:
            empty("BRIDGE", n, p, model=model or p["model"])
            place(model or p["model"], p, stretch=p.get("s", 1.0))
            n += 1
    for i, p in enumerate(plan["moored"]):
        empty("MOORED", i, p)
    for p in plan["rails"]:
        place("walk_rail", p, z=-WATER)
    for p in plan["poles"]:
        place("pole", p)
    for name, spans in (("power_line", plan["lines"]), ("drop_wire", plan["drops"])):
        for s in spans:
            a, b = (Vector((*xy(e[0], e[2]), -WATER + e[1])) for e in (s["a"], s["b"]))
            y = b - a
            x = y.cross(Vector((0, 0, 1))).normalized()
            z = x.cross(y).normalized()
            m = Matrix((x * SCALE, y * SCALE, z * SCALE)).transposed().to_4x4()
            m.translation = a
            put(name, m)

    ref = bpy.data.collections.new("ref")
    bpy.context.scene.collection.children.link(ref)
    wp = bpy.data.meshes.new("WATER_PLANE")
    wp.from_pydata([(-250, -250, 0), (250, -250, 0), (250, 250, 0), (-250, 250, 0)], [], [(0, 1, 2, 3)])
    ref.objects.link(bpy.data.objects.new("WATER_PLANE", wp))

    bpy.context.preferences.filepaths.save_version = 0
    path = os.path.join(ORG, f"village_{v}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=path)
    bpy.ops.file.make_paths_relative()  # the devcontainer mounts the repo elsewhere
    bpy.ops.wm.save_mainfile(filepath=path)
    print(f"village_{v}: {len(vis.objects)} objects, {len(sem.objects)} empties", flush=True)


def main():
    os.makedirs(ORG, exist_ok=True)
    off = offsets()
    only = [int(a) for a in sys.argv[sys.argv.index("--") + 1 :]] if "--" in sys.argv else None
    for plan in LAYOUT:
        if only is None or plan["v"] in only:
            build(plan, off[plan["v"]])
    add_to_scene()


if __name__ == "__main__":
    main()
