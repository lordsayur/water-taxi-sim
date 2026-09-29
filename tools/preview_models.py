"""Render a contact sheet of the exported GLBs, for visual verification.

Run:  blender --background --factory-startup --python tools/preview_models.py

Imports each client/assets/models/*.glb, places it on a grid, and renders one
image so the whole set can be eyeballed at once.
"""

import bpy
import math
import mathutils
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "client", "assets", "models")
OUT = "/tmp/kilo/models_contact.png"

WANT = [
    "house_a", "house_b", "house_c", "house_d", "house_e", "house_f",
    "house_g", "house_h", "pondok", "restaurant", "school", "tambing",
    "tower", "billboard", "awang_b", "awang_bro", "awang_mamat",
    "pier_ramp", "pier_rail", "pier_pillar_a", "pier_pillar_b", "pier_shield",
]

scene = bpy.context.scene
for o in list(scene.objects):
    bpy.data.objects.remove(o, do_unlink=True)

cols = 6
cell = 90.0
placed = []
for i, name in enumerate(WANT):
    path = os.path.join(MODELS, name + ".glb")
    if not os.path.exists(path):
        continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if not new:
        continue
    mn = [1e9] * 3
    mx = [-1e9] * 3
    for o in new:
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            for k in range(3):
                mn[k] = min(mn[k], w[k])
                mx[k] = max(mx[k], w[k])
    size = max(mx[k] - mn[k] for k in range(3)) or 1.0
    scale = min(1.0, 26.0 / size)
    row, col = divmod(i, cols)
    tx = (col - (cols - 1) / 2) * cell
    ty = (1.5 - row) * cell
    for o in new:
        o.scale = [s * scale for s in o.scale]
        o.location.x += tx
        o.location.y += ty
    placed.append(name)

# ground + lights + camera
bpy.ops.mesh.primitive_plane_add(size=1200)
g = bpy.context.active_object
mat = bpy.data.materials.new("g")
mat.use_nodes = True
next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.35, 0.45, 0.5, 1)
g.data.materials.append(mat)

sun = bpy.data.lights.new("s", "SUN")
sun.energy = 3
so = bpy.data.objects.new("s", sun)
scene.collection.objects.link(so)
so.rotation_euler = (math.radians(50), 0, math.radians(35))

w = bpy.data.worlds.new("w")
scene.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.7, 0.8, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.9

cam_data = bpy.data.cameras.new("c")
cam = bpy.data.objects.new("c", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
cam_data.lens = 45
cam.location = (0, -330, 240)
tgt = mathutils.Vector((0, 0, 10))
cam.rotation_euler = (tgt - mathutils.Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1600
scene.render.resolution_y = 1000
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("placed:", placed)
print("rendered", OUT)