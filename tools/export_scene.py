"""Export the static game-scene environment to client/scene.manifest.json.

Run:  blender --background --factory-startup --python tools/export_scene.py

Reads the authored values straight off the game_scene.blend objects' custom
props (no axis conversion: the props are already stored in three.js space), so
client/ocean.ts can apply the environment without a runtime class loader. The
procedural water/sky GLSL is untouched.
"""

import bpy
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCENE = os.path.join(ROOT, "assets", "blender", "templates", "game_scene.blend")
DEST = os.path.join(ROOT, "client", "scene.manifest.json")

VERSION = 1


def props(name, *keys):
    o = bpy.data.objects.get(name)
    if o is None:
        raise SystemExit(f"game_scene.blend is missing the {name} object")
    return {k: list(o[k]) if hasattr(o[k], "__len__") else float(o[k]) for k in keys}


def main():
    bpy.ops.wm.open_mainfile(filepath=SCENE)
    water = props("WATER_PLANE", "size", "cell")
    manifest = {
        "version": VERSION,
        "sun": props("SUN", "dir", "color", "intensity"),
        "hemisphere": props("HEMISPHERE", "sky", "ground", "intensity"),
        "camera": props("GAME_CAMERA", "fov", "near", "far"),
        "water": water,
    }
    with open(DEST, "w") as fh:
        json.dump(manifest, fh, indent=2)
        fh.write("\n")
    print(f"wrote {DEST}: {manifest}", flush=True)


if __name__ == "__main__":
    main()
