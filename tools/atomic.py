"""Dependency-graph traversal for collection instances (atomic-design step 3).

Collection instances are how the higher tiers (molecule/organism/template) Link
their children as single objects. Instanced geometry is NOT a real object: it
only exists in the evaluated dependency graph, so iterating `bpy.data.objects`
sees the instance Empty and never the meshes inside it. Every exporter that must
bake instanced scenes has to walk `depsgraph.object_instances` instead.

`iter_placed(depsgraph)` yields one entry per placed object -- real objects and
collection-instance copies alike -- as (evaluated object, world matrix).
`inst.object` is the evaluated object (modifiers applied), so `to_mesh()` and its
material slots are usable; `inst.matrix_world` is that copy's placement. Real,
non-instanced objects come through with `is_instance=False`; each copy of an
instanced object comes through with `is_instance=True`. This is the single
definition so the model/world/scene exporters cannot drift.
"""

import bpy


def iter_placed(depsgraph=None):
    """Yield (evaluated_object, world_matrix) for every placed object."""
    dg = depsgraph or bpy.context.evaluated_depsgraph_get()
    for inst in dg.object_instances:
        ob = inst.object
        if ob is None:
            continue
        yield ob, inst.matrix_world.copy()


def iter_placed_meshes(depsgraph=None):
    """Placed meshes only -- the common case for baking visual geometry."""
    for ob, matrix in iter_placed(depsgraph):
        if ob.type == "MESH":
            yield ob, matrix


def baked_mesh(ev, depsgraph=None):
    """A fresh standalone mesh from an evaluated object, modifiers applied."""
    return bpy.data.meshes.new_from_object(ev, depsgraph=depsgraph or bpy.context.evaluated_depsgraph_get())
