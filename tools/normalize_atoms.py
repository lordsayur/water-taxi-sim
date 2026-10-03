"""Normalise every atom .blend to the authoring conventions.

Run:  blender --background --factory-startup --python tools/normalize_atoms.py

Adds, when missing:
  - a collection ``ref`` holding a ``WATER_PLANE`` mesh (a plane at Z=0), so an
    author can see the waterline while editing. It is excluded from export and
    ignored by measurement, so it never affects a GLB or a manifest.

Idempotent: running it twice changes nothing. The .blend is the source of
truth, so this only ever adds the reference objects; it never touches the
authored meshes, materials or transforms.
"""

import bpy
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATOMS = os.path.join(ROOT, "assets", "blender", "atoms")

REF = "ref"
WATER = "WATER_PLANE"


def ensure_ref():
    scene = bpy.context.scene
    coll = bpy.data.collections.get(REF)
    if coll is None:
        coll = bpy.data.collections.new(REF)
        scene.collection.children.link(coll)
    plane = bpy.data.objects.get(WATER)
    if plane is None:
        mesh = bpy.data.meshes.new(WATER)
        # A 200 m quad at Z=0, so it reads as the waterline from any angle.
        mesh.from_pydata([(-100, -100, 0), (100, -100, 0), (100, 100, 0), (-100, 100, 0)], [], [(0, 1, 2, 3)])
        mesh.update()
        plane = bpy.data.objects.new(WATER, mesh)
        coll.objects.link(plane)
    else:
        # Make sure it lives in ref, not the model collection.
        for c in list(plane.users_collection):
            c.objects.unlink(plane)
        coll.objects.link(plane)
    plane.hide_render = True
    plane.hide_viewport = False
    plane.display_type = "WIRE"
    return coll


def main():
    for f in sorted(os.listdir(ATOMS)):
        if not f.endswith(".blend"):
            continue
        path = os.path.join(ATOMS, f)
        bpy.ops.wm.open_mainfile(filepath=path)
        before = set(bpy.data.objects.keys()) | set(bpy.data.collections.keys())
        ensure_ref()
        after = set(bpy.data.objects.keys()) | set(bpy.data.collections.keys())
        changed = before != after
        if changed:
            bpy.ops.wm.save_mainfile(filepath=path)
        print(f"{f}: {'normalized' if changed else 'already ok'}", flush=True)


if __name__ == "__main__":
    main()
