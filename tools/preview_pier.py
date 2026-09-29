"""Assemble the split pier kit parts and render, to verify the split is correct.

Run:  blender --background --factory-startup --python tools/preview_pier.py

The pier kit is exported as separate parts (ramp, rail, pillar_a, pillar_b,
shield). This rebuilds the original assembly from the original Pier.blend
positions and renders it, so the split can be checked against the source.
"""

import bpy
import math
import mathutils
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "client", "assets", "models")
OUT = "/tmp/kilo/pier_assembled.png"

# Offsets derived from the source Pier.blend world bboxes. Each exported part is
# bottom-centre-origin, so these are the source bbox bottom-centre positions.
PARTS = [
    ("pier_pillar_a", (0.0, 1.5, 0.0)),
    ("pier_pillar_b", (0.0, -1.5, 0.0)),
    ("pier_ramp", (0.0, 0.0, 9.75)),
    ("pier_rail", (-1.37, 0.0, 10.05)),
    ("pier_shield", (-1.265, -0.495, 10.37)),
]

scene = bpy.context.scene
for o in list(scene.objects):
    bpy.data.objects.remove(o, do_unlink=True)

for name, (tx, ty, tz) in PARTS:
    path = os.path.join(MODELS, name + ".glb")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in [x for x in bpy.data.objects if x not in before]:
        o.location.x += tx
        o.location.y += ty
        o.location.z += tz

sun = bpy.data.lights.new("s", "SUN")
sun.energy = 4
so = bpy.data.objects.new("s", sun)
scene.collection.objects.link(so)
so.rotation_euler = (math.radians(55), 0, math.radians(30))

w = bpy.data.worlds.new("w")
scene.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.68, 0.8, 1)

cam_data = bpy.data.cameras.new("c")
cam = bpy.data.objects.new("c", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
cam_data.lens = 45
cam.location = (14, -16, 14)
tgt = mathutils.Vector((0, 0, 6))
cam.rotation_euler = (tgt - mathutils.Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 900
scene.render.resolution_y = 900
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("rendered", OUT)