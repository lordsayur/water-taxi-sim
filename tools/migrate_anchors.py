"""Author named anchors into atom .blend files (idempotent).

Run:  blender --background --factory-startup --python tools/migrate_anchors.py

Anchors are empties carrying custom properties; the exporter writes the props to
glTF `extras` and measure_models.py reads them instead of guessing from the
silhouette. The table below is the authored truth, in *model* space (glTF, +Y up,
bottom-centre origin). Each anchor stores that model-space point as an ``at``
property (authoritative, passed straight through the exporter) and only uses the
converted Blender position for on-screen placement while editing.

`STAIR` is two empties (low/waterline end, high/deck end) plus a width, replacing
the stair heuristic. Add `_Col` colliders and `DOCK`/`RECEIVER` anchors here as
those tiers migrate.
"""

import bpy
import mathutils
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATOMS = os.path.join(ROOT, "assets", "blender", "atoms")

# model-space anchors. STAIR: {lo:[x,y,z], hi:[x,y,z], width}. Values match the
# measured Tambing stair the game's STAIR_FOOT/BERTH_Z constants pin (tests).
ANCHORS = {
    "Tambing.blend": {
        "STAIR": {"lo": [0.0, 4.5, 8.0], "hi": [0.0, 10.0, 2.26], "width": 1.31},
    },
}


def model_bbox(objs):
    mn = [1e9] * 3
    mx = [-1e9] * 3
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            for i in range(3):
                mn[i] = min(mn[i], w[i])
                mx[i] = max(mx[i], w[i])
    return mn, mx


def to_blender(m, mn, mx):
    """model (x,y,z) -> Blender (x,y,z), the inverse of export_models.py's
    bottom-centre + export_yup transform."""
    return (
        m[0] + (mn[0] + mx[0]) / 2,
        (mn[1] + mx[1]) / 2 - m[1],
        m[2] + mn[2],
    )


def add_empty(name, loc, props, coll):
    for old in [o for o in bpy.data.objects if o.name == name]:
        bpy.data.objects.remove(old, do_unlink=True)
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "ARROWS"
    e.empty_display_size = 1.0
    e.location = loc
    for k, v in props.items():
        e[k] = v
    coll.objects.link(e)
    return e


def main():
    for fname, anchors in ANCHORS.items():
        path = os.path.join(ATOMS, fname)
        bpy.ops.wm.open_mainfile(filepath=path)
        meshes = [o for o in bpy.data.objects if o.type == "MESH" and not any(c.name == "ref" for c in o.users_collection)]
        mn, mx = model_bbox(meshes)
        # Anchors are semantic, not authoring aids, so they live in the model's
        # own collection (and are exported); only WATER_PLANE is excluded.
        coll = next((c for c in bpy.data.collections if c.name != "ref"), bpy.context.scene.collection)
        for name, spec in anchors.items():
            if name == "STAIR":
                lo, hi = spec["lo"], spec["hi"]
                add_empty("STAIR", to_blender(lo, mn, mx), {"width": spec["width"], "at": lo}, coll)
                add_empty("STAIR_HI", to_blender(hi, mn, mx), {"width": spec["width"], "at": hi}, coll)
        bpy.ops.wm.save_mainfile(filepath=path)
        print(f"{fname}: anchors written", flush=True)


if __name__ == "__main__":
    main()
