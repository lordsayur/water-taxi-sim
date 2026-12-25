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
# .blend sources live in the Blender authoring tree; their textures/reference
# images stay under assets/models, which build_texmap() still walks.
BASE = os.path.join(ROOT, "assets", "blender", "atoms")
MOLECULES = os.path.join(ROOT, "assets", "blender", "molecules")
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


def read_colour(mat):
    """The authored colour of a material: its Diffuse or existing Principled Base
    Color, else None (the caller falls back to the palette)."""
    if not mat.use_nodes or not mat.node_tree:
        return None
    diff = next((n for n in mat.node_tree.nodes if n.type == "BSDF_DIFFUSE"), None)
    if diff is not None:
        return tuple(diff.inputs["Color"].default_value)
    principled = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if principled is not None and "Base Color" in principled.inputs:
        return tuple(principled.inputs["Base Color"].default_value)
    return None


def build_material(name, colour, image):
    """A fresh material with one Principled BSDF feeding one output. Recreating
    rather than mutating matters: a material appended from a source .blend can
    carry a node tree Blender names "Material Node Tree Versioning" (a read-only
    internal name), which the glTF exporter ignores and exports as white. A new
    datablock always gets the normal "Shader Nodetree"."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.85
    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        if colour is None:
            colour = palette(name)
        elif max(colour[:3]) - min(colour[:3]) < 0.02 and max(colour[:3]) > 0.7:
            colour = palette(name)
        bsdf.inputs["Base Color"].default_value = (colour[0], colour[1], colour[2], 1.0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def relink_and_convert(texmap):
    for mat in list(bpy.data.materials):
        # A material File->Linked from an atom library is read-only: a fresh
        # local replacement is still built and the baked copies are repointed to
        # it, but the linked original cannot be removed (Blender crashes). The
        # template/organism sources keep their linked materials; only the export
        # collection's baked copies are converted.
        linked = mat.library is not None
        image = colour_texture_node(mat.node_tree.nodes, texmap) if mat.use_nodes and mat.node_tree else None
        colour = read_colour(mat)
        replacement = build_material(mat.name, colour, image)
        # Rebuilt every time, so the run is idempotent and normalises the node
        # tree name. Remap every slot that pointed at the old datablock.
        old_name = mat.name
        for obj in bpy.data.objects:
            if obj.type != "MESH":
                continue
            # A mesh File->Linked from another .blend (the template's instance
            # sources) has read-only slots; only the baked local copies in the
            # export collection can be repointed.
            if obj.data is not None and obj.data.library is not None:
                continue
            for slot in obj.material_slots:
                if slot.material is mat:
                    # A slot fed by linked mesh data is DATA-linked and reads as
                    # read-only; switch it to an object-level override so the
                    # converted material can be assigned (the organism links its
                    # atom meshes, so this path is hot for the world export).
                    if slot.link != "OBJECT":
                        try:
                            slot.link = "OBJECT"
                        except Exception:
                            pass
                    slot.material = replacement
        if linked:
            # Original stays; keep the replacement name distinct so it does not
            # fight the linked datablock for the base name.
            replacement.name = old_name + "_baked"
        else:
            bpy.data.materials.remove(mat)
            replacement.name = old_name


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


# The `ref`/`_Col`/anchor conventions live in one module so the exporter (what
# ships) and the measurer (what becomes a collider) cannot drift.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from conventions import ANCHOR_NAMES, REF_COLLECTION, REF_OBJECT, is_collision  # noqa: E402


def export(texmap, blend_file, include, out_name, base=None):
    scene = bpy.data.scenes.new("E_" + out_name[:20])
    old = bpy.context.window.scene
    bpy.context.window.scene = scene
    src = os.path.join(base or BASE, blend_file)
    with bpy.data.libraries.load(src, link=False) as (df, dt):
        # Armatures come along when a model is skinned (the Awang characters);
        # the pose is baked below, so they are not exported themselves.
        # include=None exports every object (a molecule .blend is self-contained).
        dt.objects = [
            n for n in df.objects
            if include is None or n in include or n.startswith("Armature") or n in ANCHOR_NAMES
            or (is_collision(n) and any(n.startswith(i + "_") for i in include))
        ]
        dt.materials = [m for m in df.materials]
    # Filter by name before linking (a freshly appended object has no
    # users_collection yet). WATER_PLANE is the only ref object.
    def excluded(o):
        # Name prefix catches WATER_PLANE.001 (Blender's duplicate suffix).
        return o.name.startswith(REF_OBJECT) or any(c.name == REF_COLLECTION for c in o.users_collection)

    linked = [
        o for o in dt.objects
        if o is not None and o.type == "MESH" and not excluded(o) and not is_collision(o.name)
    ]
    # `_Col` collision proxies are measured (measure_models.py reads them from the
    # GLB) but never rendered, so they are included in the export.
    collisions = [
        o for o in dt.objects if o is not None and o.type == "MESH" and not excluded(o) and is_collision(o.name)
    ]
    # Match by base name: an object appended after an earlier job already used
    # the name gets a `.001` suffix from Blender.
    anchors = [
        o for o in dt.objects
        if o is not None and o.type == "EMPTY" and o.name.split(".")[0] in ANCHOR_NAMES
    ]
    if not linked:
        bpy.data.scenes.remove(scene)
        bpy.context.window.scene = old
        return f"{out_name}: NO MESH"
    for o in dt.objects:
        if o is None or excluded(o):
            continue
        # Re-link into this scratch scene; an appended object may already point at
        # its source collection, which is not in this scene.
        for c in list(o.users_collection):
            c.objects.unlink(o)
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
    # Anchors share the mesh's translation, so their exported position lands in
    # the same model space the measurer reads.
    for o in anchors:
        prep(o)
        o.matrix_world = T @ o.matrix_world

    relink_and_convert(texmap)

    bpy.ops.object.select_all(action="DESELECT")
    for o in linked + collisions:
        o.select_set(True)
    for o in anchors:
        o.select_set(True)
    bpy.context.view_layer.objects.active = linked[0]

    path = os.path.join(OUT, out_name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        # Custom props on the picked objects become glTF `extras`; the file
        # filter in measure_models.py reads anchor/col flags from there.
        export_extras=True,
    )
    dims = tuple(round(mx[i] - mn[i], 2) for i in range(3))
    # Drop every object still in this job's scratch scene, so the next job starts
    # clean (Blender would otherwise suffix a repeated name to `.001`). Iterate
    # the live scene, not dt.objects: the armature was already removed above, so
    # dt.objects holds a dangling reference for skinned models.
    for o in list(scene.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(scene)
    bpy.context.window.scene = old
    return f"{out_name:16s} dims={dims} {os.path.getsize(path)}B"


# Single-object models (tools/build_kampong.py), then the Awang characters.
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
    ("Masjid.blend", {"Masjid"}, "masjid"),
    ("Kedai.blend", {"Kedai"}, "kedai"),
    ("Bomba.blend", {"Bomba"}, "bomba"),
    ("Gangway.blend", {"Gangway"}, "gangway"),
    ("Pole.blend", {"Pole"}, "pole"),
]

# Molecules: their own .blend with all kit parts already instanced. No `include`
# filter (every mesh is exported); `base` points at the molecule directory, and
# the file stem doubles as the glTF-adjacent atom key (bridge, flyover_bridge)
# that MANIFEST composite names used to use.
MOLECULES_JOBS = [
    ("bridge.blend", "bridge"),
    ("flyover_bridge.blend", "flyover_bridge"),
    ("arch_bridge.blend", "arch_bridge"),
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
    # Molecules export every mesh in their .blend (include = None selects all).
    for blend_file, out_name in MOLECULES_JOBS:
        try:
            print(export(texmap, blend_file, None, out_name, base=MOLECULES), flush=True)
        except Exception as e:
            print(f"{out_name}: ERROR {e}", flush=True)


if __name__ == "__main__":
    main()