"""Export the custom Ravenfield models to GLB for the water-taxi game.

Run:  blender --background --python tools/export_models.py

The .blend sources were authored for Ravenfield: their materials use a bare
Diffuse BSDF (which the glTF exporter drops) and their image textures point at
Windows paths (C:\\Users\\Omar\\...). This script relinks any texture that exists
under assets/models, falls back to a named palette for the grey defaults, and
rebuilds each material as a Principled BSDF so colour survives the export.

Each model is exported bottom-centre-origin, metres, Y-up (three.js). Pier.blend
holds no single "Pier" object; it is a kit of parts, so it is exported one part
per file (ramp, rail, pillar_a, pillar_b, shield) for the game to assemble.
"""

import mathutils
import bpy
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, "assets", "models", "Model")
OUT = os.path.join(ROOT, "client", "assets", "models")

# Fallback colours, by material-name keyword, for materials that carry neither a
# texture on disk nor a meaningful diffuse colour (most ship as flat grey).
PALETTE = [
    ("window glass", (0.60, 0.75, 0.85)),
    ("pillar concrete", (0.72, 0.71, 0.67)),
    ("pillar wood", (0.32, 0.21, 0.13)),
    ("floor wood", (0.44, 0.30, 0.18)),
    ("wall", (0.62, 0.58, 0.50)),
    ("roof", (0.42, 0.18, 0.12)),
    ("frame", (0.22, 0.20, 0.18)),
    ("restaurant", (0.58, 0.47, 0.33)),
    ("house b", (0.60, 0.54, 0.44)),
    ("school", (0.70, 0.66, 0.58)),
    ("tambing", (0.55, 0.44, 0.32)),
    ("tower", (0.50, 0.45, 0.40)),
    ("pondok", (0.62, 0.50, 0.36)),
    ("skin", (0.80, 0.57, 0.44)),
    ("trouser", (0.09, 0.09, 0.09)),
    ("shirt", (0.80, 0.77, 0.09)),
    ("keris", (0.80, 0.43, 0.03)),
    ("belt", (0.60, 0.05, 0.03)),
    ("team", (0.20, 0.40, 0.70)),
    ("awng b", (0.80, 0.57, 0.44)),
    ("image", (0.70, 0.70, 0.70)),
]

FALLBACK = (0.6, 0.6, 0.6)


def palette(name):
    n = name.lower()
    for key, colour in PALETTE:
        if key in n:
            return colour
    return FALLBACK


def base_tex_name(name):
    return re.sub(r"\.\d+$", "", name).lower()


# Textures whose name marks them as a data map rather than colour. Wiring one of
# these into Base Color paints the mesh (a normal map renders blue/violet).
DATA_MAP = re.compile(r"(_n|normal|_s|specular|roughness|_r|_ao|_e|emissive)(\.|$)", re.I)


def resolve_texture(image, keep):
    """Find the on-disk file for a Blender image, or None.

    A source .blend names its image datablocks loosely: Awang Bro keeps a
    datablock called "awang_d.png" whose real file is "Awang Bro.png", and a
    team material points at "blue.psd". Match the datablock name first, then the
    filepath basename, so neither a renamed datablock nor a moved file is missed.
    """
    candidates = [base_tex_name(image.name)]
    if image.filepath:
        candidates.append(base_tex_name(os.path.basename(image.filepath)))
    for name in candidates:
        if name in keep:
            return keep[name]
    return None


def colour_texture_node(nodes, keep):
    """First TEX_IMAGE node that is a colour map and resolves on disk, else None."""
    for n in nodes:
        if n.type != "TEX_IMAGE" or not n.image:
            continue
        if DATA_MAP.search(base_tex_name(n.image.name)):
            continue
        on_disk = resolve_texture(n.image, keep)
        if not on_disk:
            continue
        try:
            n.image.filepath = on_disk
            n.image.reload()
        except Exception:
            pass
        if n.image.size[0] > 0:
            return n.image
    return None


def build_texmap():
    texmap = {}
    models = os.path.join(ROOT, "assets", "models")
    for root, _, files in os.walk(models):
        for f in files:
            if f.lower().endswith((".png", ".jpg", ".jpeg", ".psd")):
                texmap[f.lower()] = os.path.join(root, f)
    return texmap


def relink_and_convert(texmap):
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            mat.use_nodes = True
        nt = mat.node_tree
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if out is None:
            continue
        diff = next((n for n in nt.nodes if n.type == "BSDF_DIFFUSE"), None)
        colour = tuple(diff.inputs["Color"].default_value) if diff is not None else None

        image = colour_texture_node(nt.nodes, texmap)

        for link in list(out.inputs["Surface"].links):
            nt.links.remove(link)
        if diff is not None:
            nt.nodes.remove(diff)

        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = 0.85
        if image is not None:
            tex = next(n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image is image)
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            if colour is None:
                colour = palette(mat.name)
            elif max(colour[:3]) - min(colour[:3]) < 0.02 and max(colour[:3]) > 0.7:
                colour = palette(mat.name)
            bsdf.inputs["Base Color"].default_value = (colour[0], colour[1], colour[2], 1.0)
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])


def prep(o):
    o.hide_viewport = False
    o.hide_render = False
    try:
        o.hide_set(False)
    except Exception:
        pass
    if o.parent is not None:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw


# The Awang characters are skinned to an armature whose rest pose is a T-pose.
# A driver or passenger standing with arms straight out looks broken, so the
# shoulders are rotated at export to drop the arms to the sides. Both shoulders
# take -70 degrees on their local X; the mesh follows through its armature
# modifier, so this bakes into the exported vertices.
ARM_DROP_DEG = -70.0
ARM_BONES = ("Shoulder.L", "Shoulder.R")


def relax_arms():
    for ob in bpy.data.objects:
        if ob.type != "ARMATURE":
            continue
        for name in ARM_BONES:
            pb = ob.pose.bones.get(name)
            if pb is None:
                continue
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = (math.radians(ARM_DROP_DEG), 0.0, 0.0)
    bpy.context.view_layer.update()


def export(texmap, blend_file, include, out_name):
    scene = bpy.data.scenes.new("E_" + out_name[:20])
    old = bpy.context.window.scene
    bpy.context.window.scene = scene
    src = os.path.join(BASE, blend_file)
    with bpy.data.libraries.load(src, link=False) as (df, dt):
        # Armatures come along when a model is skinned (the Awang characters);
        # the pose is baked below, so they are not exported themselves.
        dt.objects = [n for n in df.objects if n in include or n.startswith("Armature")]
        dt.materials = [m for m in df.materials]
    linked = [o for o in dt.objects if o is not None and o.type == "MESH"]
    if not linked:
        bpy.data.scenes.remove(scene)
        bpy.context.window.scene = old
        return f"{out_name}: NO MESH"
    for o in dt.objects:
        if o is not None:
            scene.collection.objects.link(o)
    # Evaluate before reading matrix_world: a freshly linked object still has a
    # stale identity matrix, which would drop its parent's transform.
    bpy.context.view_layer.update()

    # Pose then bake, so a skinned model exports as a static posed mesh.
    relax_arms()
    for o in linked:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            if m.type == "ARMATURE":
                bpy.ops.object.modifier_apply(modifier=m.name)
    for o in list(scene.objects):
        if o.type == "ARMATURE":
            bpy.data.objects.remove(o, do_unlink=True)

    for o in linked:
        prep(o)
    bpy.context.view_layer.update()

    mn = [1e9] * 3
    mx = [-1e9] * 3
    for o in linked:
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            for i in range(3):
                mn[i] = min(mn[i], w[i])
                mx[i] = max(mx[i], w[i])
    T = mathutils.Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2]))
    for o in linked:
        o.matrix_world = T @ o.matrix_world

    relink_and_convert(texmap)

    bpy.ops.object.select_all(action="DESELECT")
    for o in linked:
        o.select_set(True)
    bpy.context.view_layer.objects.active = linked[0]

    path = os.path.join(OUT, out_name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    dims = tuple(round(mx[i] - mn[i], 2) for i in range(3))
    bpy.data.scenes.remove(scene)
    bpy.context.window.scene = old
    return f"{out_name:16s} dims={dims} {os.path.getsize(path)}B"


# Single-object models, then the pier kit parts.
JOBS = [
    ("House A.blend", {"House A"}, "house_a"),
    ("House B.blend", {"House B"}, "house_b"),
    ("House C.blend", {"House C"}, "house_c"),
    ("House D.blend", {"House D"}, "house_d"),
    ("House E.blend", {"House E"}, "house_e"),
    ("House F.blend", {"House F"}, "house_f"),
    ("House G.blend", {"House G"}, "house_g"),
    ("House H.blend", {"House H"}, "house_h"),
    ("Pondok.blend", {"Pondok"}, "pondok"),
    ("Restaurant.blend", {"restaurant"}, "restaurant"),
    ("School.blend", {"School"}, "school"),
    ("Tambing.blend", {"Tambing"}, "tambing"),
    ("Tower.blend", {"Tower"}, "tower"),
    ("Billboard.blend", {"Cube"}, "billboard"),
    ("Awang B.blend", {"Awang B"}, "awang_b"),
    ("Awang Bro.blend", {"Awang Bro"}, "awang_bro"),
    ("Awang Mamat.blend", {"Awang Mamat"}, "awang_mamat"),
    ("Pier.blend", {"Ramp"}, "pier_ramp"),
    ("Pier.blend", {"Rail"}, "pier_rail"),
    ("Pier.blend", {"Pillar A"}, "pier_pillar_a"),
    ("Pier.blend", {"Pillar B"}, "pier_pillar_b"),
    ("Pier.blend", {"Shield"}, "pier_shield"),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    # Drop Blender's default startup objects (Cube, Camera, Light). Under
    # --factory-startup the Cube is still in bpy.data, and the exporter would
    # write it into every GLB as an orphan node: invisible, but it bloats the
    # files and corrupts any bounds/floor measurement.
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    texmap = build_texmap()
    for job in JOBS:
        try:
            print(export(texmap, *job), flush=True)
        except Exception as e:  # keep going; report the failing model
            print(f"{job[2]}: ERROR {e}", flush=True)


if __name__ == "__main__":
    main()