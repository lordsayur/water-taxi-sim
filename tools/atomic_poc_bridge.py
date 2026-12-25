"""Atomic-design Rule 1 renames + the bridge Collection-Instance proof of concept.

Run:  blender --background --factory-startup --python tools/atomic_poc_bridge.py [-- phase ...]
      phases: rename | proof | resolve | all (default all)

Rule 1 (Single Root Collection): every atom/molecule/organism file must hold its
assets inside exactly ONE root collection named after the asset (Atom_<X>,
Molecule_<X>, Organism_Village<i>). The default `Collection` is renamed; files
that already split their content across semantics/visual are wrapped. The `ref`
collection (WATER_PLANE authoring aid) is left as its own top-level collection,
as it is excluded from every export.

Proof of concept (bridge): a scratch `.blend` that File->Links the
`Molecule_Bridge` collection and instantiates it as ONE object (an Empty with
instance_type='COLLECTION'). Opening it in Blender shows the whole bridge as a
single selectable/movable object, per Rule 4, without duplicating any mesh. The
`resolve` phase demonstrates the Dependency Graph walk that step 3 (the exporter
rewrite) will need: object_instances are the only place instanced geometry lives,
so bpy.data.objects iteration alone can never see it.
"""

import bpy
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATOMS = os.path.join(ROOT, "assets", "blender", "atoms")
MOLS = os.path.join(ROOT, "assets", "blender", "molecules")
ORGS = os.path.join(ROOT, "assets", "blender", "organisms")
POC = os.path.join(ROOT, "assets", "blender", "poc")
PROOF = os.path.join(POC, "bridge_instance_proof.blend")
BRIDGE_SRC = os.path.join(MOLS, "bridge.blend")
BRIDGE_COLL = "Molecule_Bridge"

REF = "ref"


def sanitize(name):
    return re.sub(r"[^0-9A-Za-z]", "", name)


def rename_or_wrap(path, new_name):
    """Give `path` exactly one non-ref root collection called `new_name`.

    One non-ref top-level collection -> rename it in place (atoms, molecules).
    Several -> wrap them under a fresh root (organisms, template helper). The
    `ref` collection is never touched: it is a per-file authoring aid, excluded
    from export, and lives beside the asset root."""
    bpy.ops.wm.open_mainfile(filepath=path)
    scene = bpy.context.scene
    kids = list(scene.collection.children)
    if any(c.name == new_name for c in kids):
        print(f"{os.path.basename(path)}: already ok ({new_name})", flush=True)
        return
    non_ref = [c for c in kids if c.name != REF]
    if len(non_ref) == 1:
        non_ref[0].name = new_name
        action = f"renamed root -> {new_name}"
    else:
        root = bpy.data.collections.new(new_name)
        scene.collection.children.link(root)
        for c in non_ref:
            scene.collection.children.unlink(c)
            root.children.link(c)
        action = f"wrapped {len(non_ref)} collections under {new_name}"
    bpy.ops.wm.save_as_mainfile(filepath=path)
    print(f"{os.path.basename(path)}: {action}", flush=True)


def rename_all():
    for f in sorted(glob.glob(os.path.join(ATOMS, "*.blend"))):
        stem = os.path.splitext(os.path.basename(f))[0]
        rename_or_wrap(f, "Atom_" + sanitize(stem))
    for f in sorted(glob.glob(os.path.join(MOLS, "*.blend"))):
        stem = os.path.splitext(os.path.basename(f))[0]
        rename_or_wrap(f, "Molecule_" + sanitize(stem.title()))
    for f in sorted(glob.glob(os.path.join(ORGS, "village_*.blend"))):
        stem = os.path.splitext(os.path.basename(f))[0]
        rename_or_wrap(f, "Organism_Village" + stem.rsplit("_", 1)[-1])


def build_proof():
    """A one-object scene: the bridge linked once and instanced as one Empty."""
    os.makedirs(POC, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    world = bpy.data.collections.new("Proof_World")
    scene.collection.children.link(world)
    with bpy.data.libraries.load(BRIDGE_SRC, link=True) as (df, dt):
        dt.collections = [BRIDGE_COLL]
    coll = dt.collections[0]
    if coll is None:
        raise SystemExit(f"{BRIDGE_COLL} not found in {BRIDGE_SRC}; run the rename phase first")

    empty = bpy.data.objects.new("Bridge", None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.instance_type = "COLLECTION"
    empty.instance_collection = coll
    world.objects.link(empty)

    mesh = bpy.data.meshes.new("WATER_PLANE")
    mesh.from_pydata([(-100, -100, 0), (100, -100, 0), (100, 100, 0), (-100, 100, 0)], [], [(0, 1, 2, 3)])
    mesh.update()
    water = bpy.data.objects.new("WATER_PLANE", mesh)
    water.display_type = "WIRE"
    water.hide_render = True
    ref = bpy.data.collections.new(REF)
    scene.collection.children.link(ref)
    ref.objects.link(water)

    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_as_mainfile(filepath=PROOF)
    print(f"wrote {PROOF}: 1 Empty instancing the {BRIDGE_COLL} collection", flush=True)


def resolved_instances():
    """Every evaluated collection/mesh instance as (source object, world matrix).

    This is the only reliable source of instanced geometry: bpy.data.objects
    lists the Empty, not the meshes inside the linked collection. Step 3's
    exporter must walk these instead of data.objects."""
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for inst in dg.object_instances:
        if not inst.is_instance:
            continue
        out.append((inst.instance_object, inst.matrix_world.copy()))
    return out


def demo_resolve():
    bpy.ops.wm.open_mainfile(filepath=PROOF)
    bpy.context.view_layer.update()
    insts = resolved_instances()
    print(f"depsgraph resolved {len(insts)} instanced meshes from the single Empty:", flush=True)
    for obj, mat in insts[:12]:
        loc = tuple(round(v, 3) for v in mat.translation)
        print(f"  {obj.name:20s} loc={loc}", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    phases = set(argv) or {"all"}
    if "rename" in phases or "all" in phases:
        rename_all()
    if "proof" in phases or "all" in phases:
        build_proof()
    if "resolve" in phases or "all" in phases:
        demo_resolve()


if __name__ == "__main__":
    main()
