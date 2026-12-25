"""Flatten collection instances to standalone objects, for GLB export (step 3).

Run:  blender --background --factory-startup --python tools/export_atomic.py -- <in.blend> <out.glb>

A scene assembled from collection instances has no real mesh objects at the top
level -- the visible geometry lives inside linked collections. This flattens the
evaluated dependency graph (`iter_placed`) into standalone mesh objects at their
world transforms, then exports them, so a molecule/organism/template authored
with Rule 4 instancing bakes into the same flat GLB three.js already loads.
`bpy.data.objects` iteration alone would export an empty file.

`bake_placed()` and `export_instanced()` are reusable from the other exporters
(export_world.py drives the template this way); the WORLD-specific filtering
(WATER_PLANE, semantics) stays with the callers.
"""

import bpy
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from atomic import baked_mesh, iter_placed  # noqa: E402
from conventions import is_ref_name  # noqa: E402


def bake_placed(depsgraph, out_collection):
    """Flatten every placed mesh under `out_collection` as a real object at its
    world transform.

    Meshes are baked with modifiers applied and deduplicated by source object, so
    the many instances of one atom share a single mesh datablock (the glTF
    exporter then shares it too, instead of writing N copies). Semantics/env
    empties are not flattened: the manifest, not the GLB, carries that data.
    Returns the placed mesh count."""
    meshes = {}
    n = 0
    for ev, matrix in iter_placed(depsgraph):
        if ev.type != "MESH":
            continue
        if is_ref_name(ev.name) or any(c.name == "ref" for c in ev.users_collection):
            continue
        # Key on the source mesh datablock, not the object name: every instance
        # of an atom shares one linked mesh, so baking once and sharing it keeps
        # the GLB compact and lets the exporter dedupe, exactly as the linked
        # atom meshes did.
        mesh = meshes.get(ev.data)
        if mesh is None:
            mesh = baked_mesh(ev, depsgraph)
            mesh.name = ev.name
            for slot in ev.material_slots:
                if slot.material:
                    mesh.materials.append(slot.material)
            meshes[ev.data] = mesh
        clone = bpy.data.objects.new(ev.name, mesh)
        out_collection.objects.link(clone)
        clone.matrix_world = matrix
        n += 1
    return n


def export_instanced(blend_path, glb_path, callback=None):
    """Open `blend_path`, flatten it with `bake_placed`, and export a GLB.
    `callback` runs after the scene is built and before export, for material
    fixups. Returns (collection, mesh_count)."""
    if os.path.abspath(bpy.data.filepath) != os.path.abspath(blend_path):
        bpy.ops.wm.open_mainfile(filepath=blend_path)
    bpy.context.view_layer.update()

    # Bake into a collection that lives only in a fresh export scene, leaving the
    # source scene (with its linked libraries) untouched. Removing the source in
    # place crashes Blender's exporter.
    scene = bpy.data.scenes.new("EXPORT")
    out = bpy.data.collections.new("atomic_export")
    scene.collection.children.link(out)
    n = bake_placed(bpy.context.evaluated_depsgraph_get(), out)

    if callback is not None:
        callback()

    bpy.context.window.scene = scene
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for o in out.objects:
        o.select_set(True)
    if out.objects:
        bpy.context.view_layer.objects.active = out.objects[0]
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        # Custom props reach glTF as `extras`; measurement reads MOLECULE.deck
        # and STAIR anchors from the baked GLB.
        export_extras=True,
    )
    return out, n


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    blend_path, glb_path = argv[0], argv[1]
    _, n = export_instanced(blend_path, glb_path)
    print(f"wrote {glb_path}: {n} resolved meshes", flush=True)


if __name__ == "__main__":
    main()
