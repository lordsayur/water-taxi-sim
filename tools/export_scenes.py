"""Export each organism scene to its own GLB for Storybook.

Run:  blender --background --factory-startup --python tools/export_scenes.py

Every tier is a `.blend` scene; the atoms/molecules already bake to
client/assets/models/*.glb (the models manifest), but the per-village organisms
have no standalone GLB -- only the assembled world does. This bakes each
assets/blender/organisms/village_<i>.blend to client/assets/scenes/village_<i>.glb
so Storybook can show one village in isolation, exactly as authored, beside the
whole-world template view.
"""

import glob
import os
import re
import sys

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_models import build_texmap, relink_and_convert  # noqa: E402
from export_atomic import export_instanced  # noqa: E402

ORGANISMS = os.path.join(ROOT, "assets", "blender", "organisms")
OUT = os.path.join(ROOT, "client", "assets", "scenes")


def organism_files():
    files = glob.glob(os.path.join(ORGANISMS, "village_*.blend"))
    return sorted(files, key=lambda p: int(re.search(r"village_(\d+)", p).group(1)))


def main():
    os.makedirs(OUT, exist_ok=True)
    for path in organism_files():
        name = os.path.splitext(os.path.basename(path))[0]
        glb = os.path.join(OUT, name + ".glb")
        _, n = export_instanced(path, glb, callback=lambda: relink_and_convert(build_texmap()))
        print(f"wrote {glb}: {n} meshes", flush=True)


if __name__ == "__main__":
    main()
