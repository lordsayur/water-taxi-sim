"""Export the village organism: client/village.manifest.json + village.glb.

Run:  blender --background --factory-startup --python tools/export_world.py

The manifest is the collision/gameplay product (docks, buildings, per-instance
placement) read by the server and the client; village.glb is the visual product
for the client. Both come from assets/blender/world/village.blend, so the .blend
is the single source of truth. Instance placement is read from the DOCK_*,
BUILDING_*, BRIDGE_* and FLYOVER_* empties' custom props.

No axis conversion here: the props are already stored in three.js space (+Y up),
matching client/models.manifest.json and the client/server code.
"""

import bpy
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# The organism links its atom meshes (atomic-design sharing), so their material
# slots point at the atoms' raw Diffuse BSDF materials, which the glTF exporter
# drops. Reuse the model exporter's fixup so the baked organism keeps its
# colours and textures.
from export_models import build_texmap, relink_and_convert  # noqa: E402
SCENE = os.path.join(ROOT, "assets", "blender", "world", "village.blend")
DEST_MANIFEST = os.path.join(ROOT, "client", "village.manifest.json")
GLB_DIR = os.path.join(ROOT, "client", "assets", "world")
GLB = os.path.join(GLB_DIR, "village.glb")

VERSION = 1


def val(o, key):
    return o[key] if key in o else None


def main():
    bpy.ops.wm.open_mainfile(filepath=SCENE)
    sem = next((c for c in bpy.data.collections if c.name == "semantics"), None)
    if sem is None:
        raise SystemExit("village.blend has no `semantics` collection")

    docks, buildings, instances = [], [], []
    for o in sem.objects:
        kind = o.name.split("_")[0]
        model = val(o, "model") or ("tambing" if kind == "DOCK" else None)
        x, z, yaw = float(o["x"]), float(o["z"]), float(o["yaw"])
        instances.append({"model": model, "x": round(x, 4), "z": round(z, 4), "yaw": round(yaw, 2)})
        if kind == "DOCK":
            docks.append({
                "name": o["name"], "x": round(x, 4), "z": round(z, 4), "yaw": round(yaw, 2),
                "berth": list(o["berth"]), "village": int(o["village"]),
            })
        elif kind == "BUILDING":
            buildings.append({
                "name": model, "x": round(x, 4), "z": round(z, 4), "yaw": round(yaw, 2),
                "path": json.loads(o["path"]), "village": int(o["village"]),
            })
        elif kind == "FLYOVER":
            pass  # carried in instances

    # prefabScale/deckY are deliberately absent: placement scale and deck height
    # stay compile-time constants in shared/prefabs.ts (PREFAB_SCALE, DECK_Y), so
    # there is one source. Duplicating them here would be inert.
    manifest = {
        "version": VERSION,
        "docks": docks,
        "buildings": buildings,
        "instances": instances,
    }
    with open(DEST_MANIFEST, "w") as fh:
        json.dump(manifest, fh, indent=2, sort_keys=True)
        fh.write("\n")

    # Visual product: every mesh in the `visual` collection, applied. Rebuild
    # each material as a Principled BSDF first, exactly as the atom/molecule
    # exporters do, or the linked raw materials export white/no-texture.
    relink_and_convert(build_texmap())

    os.makedirs(GLB_DIR, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    n = 0
    for o in bpy.data.objects:
        if o.type == "MESH" and any(c.name == "visual" for c in o.users_collection):
            o.select_set(True)
            n += 1
    if n:
        bpy.ops.export_scene.gltf(
            filepath=GLB, export_format="GLB", use_selection=True,
            export_apply=True, export_yup=True,
        )
    print(f"wrote {DEST_MANIFEST}: {len(docks)} docks, {len(buildings)} buildings, {len(instances)} instances", flush=True)
    print(f"wrote {GLB}: {n} meshes", flush=True)


if __name__ == "__main__":
    main()
