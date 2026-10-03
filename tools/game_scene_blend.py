"""Create/refresh the baked game-scene .blend (idempotent).

Run:  blender --background --factory-startup --python tools/game_scene_blend.py

The scene owns the static environment that used to be hard-coded in
client/ocean.ts: the sun direction/colour/intensity, the hemisphere light, the
camera lens, and the water-plane size. Authoritative values are stored as custom
props (exported to glTF extras by tools/export_scene.py); the object positions
and datablocks are only there so an author can see and edit the setting in
Blender. The procedural water/sky GLSL stays in client/ocean.ts.

Ordering is fixed and object names are unique, so a re-run produces no diff.
"""

import bpy
import mathutils
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORLD = os.path.join(ROOT, "assets", "blender", "world")
OUT = os.path.join(WORLD, "game_scene.blend")

# Environment values, in three.js space (+Y up). Kept in one place so the blend
# and the manifest agree.
SUN_DIR = [0.45, 0.55, 0.7]
SUN_COLOR = [1.0, 1.0, 1.0]
SUN_INTENSITY = 2.5
SKY = [0.74, 0.85, 1.0]
GROUND = [0.16, 0.23, 0.16]
HEMI_INTENSITY = 1.2
CAMERA = {"fov": 60.0, "near": 0.1, "far": 2000.0}
WATER_SIZE = 240.0
WATER_CELL = 240.0 / 400.0


def three_to_blender(v):
    """three.js (x, y, z) with +Y up -> Blender (x, y, z) with +Z up."""
    return (v[0], -v[2], v[1])


def wipe():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def main():
    wipe()
    scene = bpy.context.scene
    ref = bpy.data.collections.new("ref")
    scene.collection.children.link(ref)
    env = bpy.data.collections.new("env")
    scene.collection.children.link(env)

    # Water reference plane.
    mesh = bpy.data.meshes.new("WATER_PLANE")
    mesh.from_pydata([(-100, -100, 0), (100, -100, 0), (100, 100, 0), (-100, 100, 0)], [], [(0, 1, 2, 3)])
    mesh.update()
    water = bpy.data.objects.new("WATER_PLANE", mesh)
    water.display_type = "WIRE"
    water.hide_render = True
    water["size"] = WATER_SIZE
    water["cell"] = WATER_CELL
    ref.objects.link(water)

    # Sun: an empty at the sun direction, carrying the authoritative three-space
    # direction/colour/intensity.
    sun_dir = mathutils.Vector(SUN_DIR).normalized()
    sun = bpy.data.objects.new("SUN", None)
    sun.empty_display_type = "SINGLE_ARROW"
    sun.location = three_to_blender(sun_dir * 50)
    sun.rotation_mode = "QUATERNION"
    sun.rotation_quaternion = sun_dir.to_track_quat("Z", "Y")
    sun["dir"] = list(SUN_DIR)
    sun["color"] = list(SUN_COLOR)
    sun["intensity"] = SUN_INTENSITY
    env.objects.link(sun)

    hemi = bpy.data.objects.new("HEMISPHERE", None)
    hemi.empty_display_type = "SPHERE"
    hemi["sky"] = list(SKY)
    hemi["ground"] = list(GROUND)
    hemi["intensity"] = HEMI_INTENSITY
    env.objects.link(hemi)

    cam_data = bpy.data.cameras.new("GAME_CAMERA")
    cam_data.lens_unit = "FOV"
    cam_data.angle = CAMERA["fov"] * 3.141592653589793 / 180.0
    cam_data.clip_start = CAMERA["near"]
    cam_data.clip_end = CAMERA["far"]
    cam = bpy.data.objects.new("GAME_CAMERA", cam_data)
    cam["fov"] = CAMERA["fov"]
    cam["near"] = CAMERA["near"]
    cam["far"] = CAMERA["far"]
    env.objects.link(cam)

    bpy.ops.wm.save_as_mainfile(filepath=OUT)
    print(f"wrote {OUT}", flush=True)


if __name__ == "__main__":
    main()
