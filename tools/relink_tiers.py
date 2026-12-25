"""Relink the flattened molecule/organism .blend files to share atom mesh data.

Run:  blender --background --factory-startup --python tools/relink_tiers.py

The molecule and organism .blend files were originally *baked*: every atom mesh
was duplicated into them, so editing an atom did not propagate. This tool
converts them in place to atomic-design sharing: each pier/building object's mesh
data is repointed at a File->Linked copy of its source atom mesh (Pier.blend,
House *.blend, ...). Object transforms, collision proxies and semantic empties
are left untouched, so an existing authored layout -- including manual edits --
is preserved while a later atom edit now shows through on the next export.

Idempotent: running it again repoints the already-linked objects to the same
linked meshes. Afterwards, re-bake the artifacts with `npm run assets`.
"""

import bpy
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATOMS = os.path.join(ROOT, "assets", "blender", "atoms")
MOLS = os.path.join(ROOT, "assets", "blender", "molecules")
ORGANISMS = os.path.join(ROOT, "assets", "blender", "organisms")

# base object name -> (atom .blend, atom object name). The base strips the
# instance suffix (`pier_ramp_07`, `House A.001` -> `House A`) before lookup.
ATOM_OF = {
    "pier_ramp": ("Pier.blend", "Ramp"),
    "pier_rail": ("Pier.blend", "Rail"),
    "pier_shield": ("Pier.blend", "Shield"),
    "pier_pillar_a": ("Pier.blend", "Pillar A"),
    "pier_pillar_b": ("Pier.blend", "Pillar B"),
    "House A": ("House A.blend", "House A"),
    "House B": ("House B.blend", "House B"),
    "House C": ("House C.blend", "House C"),
    "House D": ("House D.blend", "House D"),
    "House E": ("House E.blend", "House E"),
    "House F": ("House F.blend", "House F"),
    "House G": ("House G.blend", "House G"),
    "House H": ("House H.blend", "House H"),
    "School": ("School.blend", "School"),
    "Tambing": ("Tambing.blend", "Tambing"),
    "Tower": ("Tower.blend", "Tower"),
    "restaurant": ("Restaurant.blend", "restaurant"),
    "Cube": ("Billboard.blend", "Cube"),
}

TARGETS = [
    os.path.join(MOLS, "bridge.blend"),
    os.path.join(MOLS, "flyover_bridge.blend"),
    os.path.join(MOLS, "arch_bridge.blend"),
]


def village_targets():
    """Every per-village organism, so each shares its atom mesh data."""
    return sorted(__import__("glob").glob(os.path.join(ORGANISMS, "village_*.blend")))


def base_name(name):
    # Strip Blender's duplicate suffix first (`pier_ramp_00.001`), then the
    # instance index (`pier_ramp_00` -> `pier_ramp`), so both reach the atom key.
    return re.sub(r"_\d+$", "", re.sub(r"\.\d+$", "", name))


def linked_meshes():
    """File->Link every atom, returning base -> linked mesh datablock. Must be
    called *after* opening the target `.blend`: an absolute link path keeps the
    library reachable whatever directory the repo lives in, and `open_mainfile`
    would otherwise drop datablocks linked before it."""
    by_base = {}
    for base, (blend, obj_name) in ATOM_OF.items():
        path = os.path.join(ATOMS, blend)
        with bpy.data.libraries.load(path, link=True) as (df, dt):
            dt.objects = [obj_name]
        obj = dt.objects[0]
        if obj is None or obj.data is None:
            print(f"  WARN: {blend}:{obj_name} not found", flush=True)
            continue
        by_base[base] = obj.data
    return by_base


def relink(path):
    bpy.ops.wm.open_mainfile(filepath=path)
    meshes = linked_meshes()
    linked = changed = 0
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        m = meshes.get(base_name(o.name))
        if m is None:
            continue
        linked += 1
        if o.data is not m:
            o.data = m
            changed += 1
    # Keep the link relative to the file, or opening the repo elsewhere (the
    # devcontainer mounts it at a different path) cannot resolve the atom.
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_as_mainfile(filepath=path)
    print(f"{os.path.relpath(path, ROOT)}: {linked} linked, {changed} repointed", flush=True)


def main():
    for path in TARGETS + village_targets():
        relink(path)


if __name__ == "__main__":
    main()
