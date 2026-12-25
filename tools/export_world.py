"""Export the world: client/village.manifest.json + village.glb.

Run:  blender --background --factory-startup --python tools/export_world.py

The world is derived from the game-scene template
(assets/blender/templates/game_scene.blend). That template File->Links every
per-village organism (assets/blender/organisms/village_<i>.blend) and instances
it as one collection-instance object, so this tool walks the template's
evaluated dependency graph (tools/export_atomic.py) to flatten the world into
client/assets/world/village.glb. `bpy.data.objects` iteration would see only the
instance Empties, not the geometry.

The manifest is the collision/gameplay product (docks, buildings, per-instance
placement) read by the server and the client. It comes from the same template
graph: each organism's semantic empties (DOCK_*, BUILDING_*, BRIDGE_*,
FLYOVER_*) are placed by their real transform (Blender +Z up, converted to the
three.js +Y-up space the client/server use), so moving one in Blender moves its
collision, and moving a whole village in the template moves it too. Empties
carry only `model`, `name`, `berth`, `village` and `path` as custom props.
"""

import bpy
import json
import math
import mathutils
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# Organisms link their atom meshes (atomic-design sharing), so their material
# slots point at the atoms' raw Diffuse BSDF materials, which the glTF exporter
# drops. Reuse the model exporter's fixup so the baked world keeps its colours
# and textures.
from export_models import build_texmap, relink_and_convert  # noqa: E402
from atomic import iter_placed  # noqa: E402
from export_atomic import bake_placed  # noqa: E402
from conventions import is_ref_name  # noqa: E402
SCENE = os.path.join(ROOT, "assets", "blender", "templates", "game_scene.blend")
DEST_MANIFEST = os.path.join(ROOT, "client", "village.manifest.json")
GLB_DIR = os.path.join(ROOT, "client", "assets", "world")
GLB = os.path.join(GLB_DIR, "village.glb")

VERSION = 1
MAX_WALK_GAP = 15  # metres from a walk's last point to its village's nearest dock


SEMANTIC = re.compile(r"^(DOCK|BUILDING|BRIDGE|FLYOVER|MOORED)_(\d+)_(\d+)$")
KIND_ORDER = {"DOCK": 0, "BUILDING": 1, "BRIDGE": 2, "FLYOVER": 3, "MOORED": 4}


def load_semantics():
    """Every organism's semantic empties as (name, world matrix), read from the
    template's evaluated depsgraph so placement is the empty's real transform
    (including the village's instance offset in the template) -- the same data
    the GLB is baked from, so collision cannot drift from what is drawn. Sorted
    (village, kind, index) so the manifest is stable. Also returns each
    village's instance matrix, which carries the authored walk paths."""
    bpy.ops.wm.open_mainfile(filepath=SCENE)
    bpy.context.view_layer.update()
    sem = []
    for ev, matrix in iter_placed(bpy.context.evaluated_depsgraph_get()):
        m = SEMANTIC.match(ev.name)
        if ev.type == "EMPTY" and m:
            sem.append((ev.original, matrix, (int(m.group(2)), KIND_ORDER[m.group(1)], int(m.group(3)))))
    villages = {
        int(m.group(1)): o.matrix_world.copy()
        for o in bpy.data.objects
        if (m := re.match(r"^Organism_Village(\d+)$", o.name)) and o.instance_type == "COLLECTION"
    }
    sem.sort(key=lambda t: t[2])
    return [(o, mx) for o, mx, _ in sem], villages


def build_manifest(sem, villages):
    docks, buildings, instances, moored = [], [], [], []
    for o, mx in sem:
        kind = o.name.split("_")[0]
        model = o.get("model") or ("tambing" if kind == "DOCK" else None)
        # Blender (x, y) -> three.js (x, z = -y); yaw about +Z -> about +Y.
        x, z, yaw = mx.translation.x, -mx.translation.y, math.degrees(mx.to_euler().z)
        yaw = 180.0 if yaw < -179.99 else yaw  # one spelling of a half turn
        if kind == "MOORED":  # a resident's boat: collides, but the client draws and floats it
            moored.append({"x": round(x, 4), "z": round(z, 4), "yaw": round(yaw, 2)})
            continue
        instances.append({"model": model, "x": round(x, 4), "z": round(z, 4), "yaw": round(yaw, 2)})
        if kind == "DOCK":
            docks.append({
                "name": o["name"], "x": round(x, 4), "z": round(z, 4), "yaw": round(yaw, 2),
                "berth": list(o["berth"]), "village": int(o["village"]),
            })
        elif kind == "BUILDING":
            # ponytail: walk paths stay authored per village (a JSON prop in the
            # organism's space); upgrade = derive them from the bridge graph.
            vm = villages[int(o["village"])]
            path = [[round(v.x, 4), round(-v.y, 4)] for v in (vm @ mathutils.Vector((px, -pz, 0)) for px, pz in json.loads(o["path"]))]
            path[0] = [round(x, 4), round(z, 4)]
            buildings.append({
                "name": model, "x": round(x, 4), "z": round(z, 4), "yaw": round(yaw, 2),
                "path": path, "village": int(o["village"]),
            })
    # A walk ends at its village's Tambing; one that does not has drifted from
    # its dock (a dock dragged away, or an organism moved without its paths).
    bad = [
        b["name"] for b in buildings
        if min(math.hypot(b["path"][-1][0] - d["x"], b["path"][-1][1] - d["z"]) for d in docks if d["village"] == b["village"]) > MAX_WALK_GAP
    ]
    if bad:
        sys.exit(f"walk paths end more than {MAX_WALK_GAP} m from their dock: {bad}")
    # prefabScale/deckY are deliberately absent: placement scale and deck height
    # stay compile-time constants in shared/prefabs.ts (PREFAB_SCALE, DECK_Y), so
    # there is one source. Duplicating them here would be inert.
    return {"version": VERSION, "docks": docks, "buildings": buildings, "instances": instances, "moored": moored}


def export_village_glb():
    """Open the template and flatten its collection instances into village.glb.
    Returns the mesh count."""
    bpy.ops.wm.open_mainfile(filepath=SCENE)
    bpy.context.view_layer.update()

    vis = bpy.data.collections.new("visual")
    n = bake_placed(bpy.context.evaluated_depsgraph_get(), vis)

    # Rebuild each material as a Principled BSDF first, exactly as the
    # atom/molecule exporters do, or the linked raw materials export
    # white/no-texture.
    relink_and_convert(build_texmap())

    # Export from a fresh scene holding only the baked collection. Removing the
    # template's linked-library objects in place crashes Blender's exporter, so
    # the source scene is left untouched and the copies are moved to a new one.
    scene = bpy.data.scenes.new("EXPORT")
    scene.collection.children.link(vis)
    old = bpy.context.window.scene
    bpy.context.window.scene = scene
    bpy.context.view_layer.update()

    os.makedirs(GLB_DIR, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in vis.objects:
        o.select_set(True)
    if vis.objects:
        bpy.context.view_layer.objects.active = vis.objects[0]
    bpy.ops.export_scene.gltf(
        filepath=GLB, export_format="GLB", use_selection=True,
        # Only EXPORT: the template's own scene would ride along as a hidden
        # second scene carrying a selected organism instance.
        use_active_scene=True,
        export_apply=True, export_yup=True,
    )
    bpy.context.window.scene = old
    return n


def main():
    sem, villages = load_semantics()
    manifest = build_manifest(sem, villages)
    with open(DEST_MANIFEST, "w") as fh:
        json.dump(manifest, fh, indent=2, sort_keys=True)
        fh.write("\n")
    print(
        f"wrote {DEST_MANIFEST}: {len(manifest['docks'])} docks, "
        f"{len(manifest['buildings'])} buildings, {len(manifest['instances'])} instances",
        flush=True,
    )

    n = export_village_glb()
    print(f"wrote {GLB}: {n} meshes", flush=True)


if __name__ == "__main__":
    main()
