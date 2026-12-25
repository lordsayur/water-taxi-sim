"""Bake the molecule .blend files (bridge, flyover_bridge, arch_bridge) from the pier kit.

Run:  blender --background --factory-startup --python tools/molecules_blend.py
      [-- arch_bridge]     (bake only the named molecule; default bakes all)

Molecules replace the code-only COMPOSITES in shared/prefabs.ts. Each File->Links
the pier-kit atom meshes (Pier.blend -> pier_ramp/rail/shield/pillar_a/pillar_b)
as linked objects and reproduces the exact placement the game used, so a baked
molecule's geometry and colliders match the old composite assembly and an atom
edit propagates here on re-export. The
layout is a direct port of `flyoverParts()`; the derived deck and pillar list are
baked into the exported root, so client/prefabs.ts reads a molecule from the
measured manifest exactly as it reads an atom.

Deterministic: object names are fixed, objects are linked in a fixed order, and
the layout is pure arithmetic.
"""

import bpy
import json
import math
import mathutils
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATOMS = os.path.join(ROOT, "assets", "blender", "atoms")
MOLS = os.path.join(ROOT, "assets", "blender", "molecules")
PIER = os.path.join(ATOMS, "Pier.blend")
ATOM_MANIFEST = os.path.join(ROOT, "client", "models.manifest.json")

# --- layout constants, mirrored from shared/prefabs.ts ---------------------
DEG = math.pi / 180.0
SLAB = 0.3
PILLAR_H = 9.75
BASE = 9.75
PILLAR_R = 0.4
RAMP_R = 0.45


def rot_x(deg):
    c, s = math.cos(deg * DEG), math.sin(deg * DEG)
    return [[1, 0, 0], [0, c, -s], [0, s, c]]


def apply3(m, v):
    return (m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
            m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
            m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2])


def vadd(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def railed_span(parts, zc, slab_bottom, r):
    R = rot_x(r)
    origin = (0.0, slab_bottom, zc)
    def put(name, local, collide):
        parts.append({"name": name, "offset": vadd(origin, apply3(R, local)), "rot": (r, 0, 0), "collide": collide})
    put("pier_ramp", (0, 0, 0), False)
    for sx in (-1, 1):
        put("pier_rail", (sx * 1.3, SLAB, 0), False)
        put("pier_shield", (sx * 1.4, SLAB, -1.5), False)
        put("pier_shield", (sx * 1.4, SLAB, 1.5), False)


def span_pillars(parts, zc, slab_bottom, slope=0.0):
    R = rot_x(slope)
    for dz in (-1.5, 1.5):
        off = apply3(R, (0, 0, dz))
        h = slab_bottom + off[1]
        parts.append({
            "name": "pier_pillar_a" if dz < 0 else "pier_pillar_b",
            "offset": (0, 0, zc + off[2]),
            "rot": (0, 0, 0),
            "scale": (1, h / PILLAR_H, 1),
            "collide": True,
        })


def flyover_parts():
    SPAN, ANGLE = 6.0, 30.0
    RUN = SPAN * math.cos(ANGLE * DEG)
    RISE = SPAN * math.sin(ANGLE * DEG)
    parts = []
    z = 0.0

    def level(slab_bottom, support):
        nonlocal z
        railed_span(parts, z + SPAN / 2, slab_bottom, 0)
        if support:
            span_pillars(parts, z + SPAN / 2, slab_bottom)
        z += SPAN

    def ramp(frm, direction):
        nonlocal z
        slab_bottom = frm + (RISE / 2 if direction == -1 else -RISE / 2)
        railed_span(parts, z + RUN / 2, slab_bottom, direction * ANGLE)
        span_pillars(parts, z + RUN / 2, slab_bottom, direction * ANGLE)
        z += RUN

    def end_pillar(zc, slab_bottom):
        parts.append({
            "name": "pier_pillar_a",
            "offset": (0, 0, zc),
            "rot": (0, 0, 0),
            "scale": (1, slab_bottom / PILLAR_H, 1),
            "collide": True,
        })

    level(BASE, True)
    ramp(BASE, -1)
    ramp(BASE + RISE, -1)
    top_start = z
    level(BASE + 2 * RISE, False)
    level(BASE + 2 * RISE, False)
    top_end = z
    end_pillar(top_start + 0.4, BASE + 2 * RISE)
    end_pillar(top_end - 0.4, BASE + 2 * RISE)
    ramp(BASE + 2 * RISE, 1)
    ramp(BASE + RISE, 1)
    level(BASE, True)

    cz = z / 2
    for p in parts:
        p["offset"] = (p["offset"][0], p["offset"][1], p["offset"][2] - cz)
    return parts


def arch_parts():
    """A humpback footbridge over a narrow water lane: one 30 degree ramp up and one
    down, deck at the bridge deck height at both ends. Only the two bank pillars
    collide, so nothing stands in the lane (unlike the flyover, whose legs run its
    whole length). ~8.8 m long in the game, apex ~2.55 m above the deck."""
    SPAN, ANGLE = 6.0, 30.0
    RUN = SPAN * math.cos(ANGLE * DEG)
    RISE = SPAN * math.sin(ANGLE * DEG)
    parts = []
    railed_span(parts, RUN / 2, BASE + RISE / 2, -ANGLE)
    railed_span(parts, RUN * 1.5, BASE + RISE / 2, ANGLE)
    for zc in (0.4, 2 * RUN - 0.4):
        parts.append({"name": "pier_pillar_a", "offset": (0, 0, zc), "rot": (0, 0, 0), "scale": (1, 1, 1), "collide": True})
    cz = RUN
    for p in parts:
        p["offset"] = (p["offset"][0], p["offset"][1], p["offset"][2] - cz)
    return parts


def arch_from_flyover(insts):
    """Place the arch's sloped spans exactly as the committed flyover has them.

    The flyover's ramps, rails and shields were baked with an orientation this
    script's own composition does not reproduce under Blender 5 (matrix_world of an
    unevaluated library object is the identity), so the arch borrows its two spans
    straight from flyover_bridge.blend: the first rising span and the last falling
    span, slid together so they meet at the apex. Parts are in `railed_span` order
    (ramp, rail, shield, shield, rail, shield, shield), so they map one to one."""
    with bpy.data.libraries.load(os.path.join(MOLS, "flyover_bridge.blend"), link=False) as (df, dt):
        dt.objects = [n for n in df.objects if n.startswith(("pier_ramp_", "pier_rail_", "pier_shield_", "pier_pillar_a_07"))]
    # Blender suffixes a loaded name that clashes with one already in the file.
    fly = {o.name.split(".")[0]: o.matrix_basis.copy() for o in dt.objects if o}
    for o in dt.objects:
        if o:
            bpy.data.objects.remove(o, do_unlink=True)
    names = lambda first: [n for i, n in enumerate(sorted(fly, key=lambda k: int(k.rsplit("_", 1)[1]))) if first <= int(n.rsplit("_", 1)[1]) < first + 7]
    up, down = names(9), names(52)
    assert len(up) == 7 and len(down) == 7, (up, down)
    # Rising span's high end is at z=-11.08, falling span's at +11.08 (glTF): slide
    # the falling one by -22.16 in z, i.e. +22.16 in Blender y.
    slide = mathutils.Matrix.Translation((0, 2 * (13.68 - 2.598), 0))
    for k, (_, o) in enumerate(insts[:14]):
        o.matrix_basis = fly[up[k]] if k < 7 else slide @ fly[down[k - 7]]
    # Bank pillars: the flyover's end pillar slid under each low end (z=-16.28, -5.88),
    # 0.4 m inside it. Pillar A's mesh sits 1.5 m behind its origin, hence the +1.5.
    base = fly["pier_pillar_a_07"]
    for (_, o), zc in zip(insts[14:], (-16.28 + 0.4 + 1.5, -5.88 - 0.4 + 1.5)):
        m = base.copy()
        m.translation = (m.translation.x, -zc, m.translation.z)
        o.matrix_basis = m


def bridge_parts():
    return [
        {"name": "pier_pillar_a", "offset": (0, 0, -1.5), "rot": (0, 0, 0), "collide": True},
        {"name": "pier_pillar_b", "offset": (0, 0, 1.5), "rot": (0, 0, 0), "collide": True},
        {"name": "pier_ramp", "offset": (0, 9.75, 0), "rot": (0, 0, 0), "collide": False},
    ]


def obj_bounds(o):
    """World-space bounds from the mesh vertices, not bound_box (which is stale
    for a freshly appended object in background mode)."""
    mn = [1e9] * 3
    mx = [-1e9] * 3
    for v in o.data.vertices:
        w = o.matrix_basis @ v.co
        for i in range(3):
            mn[i] = min(mn[i], w[i]); mx[i] = max(mx[i], w[i])
    return mn, mx


def gltf_to_blender(v):
    """glTF model space (x, y, z; +Y up) -> Blender (x, y, z; +Z up), the mapping
    export_models.py's export_yup reverses."""
    return (v[0], -v[2], v[1])


def link_atoms():
    """Return each pier-kit mesh as a linked duplicate at its own bottom-centre
    origin, matching how the game places a part's GLB (tools/export_models.py
    exports each part bottom-centre).

    Atom objects are File->Linked (`link=True`), so the molecule shares the
    atom's mesh data and an atom edit shows through on the next export
    (atomic-design propagation). A linked library object is read-only, so each
    is duplicated (`.copy()`, which shares the linked mesh) before its origin is
    recentred; the atom library itself is never modified. The templates are not
    linked into any collection -- `build()` places its own linked copies."""
    with bpy.data.libraries.load(PIER, link=True) as (df, dt):
        dt.objects = [n for n in df.objects if n in {"Ramp", "Rail", "Shield", "Pillar A", "Pillar B"}]
    by_name = {}
    for o in dt.objects:
        if o is None:
            continue
        dup = o.copy()  # linked-data duplicate: same (linked) mesh, own transform
        # matrix_basis, not matrix_world: Blender 5 leaves an unevaluated library
        # object's matrix_world at the identity, so the atom's authored 90 degree
        # lay-flat turn would be lost. Fold the parent chain in by hand.
        world = dup.matrix_basis.copy()
        par = dup.parent
        pinv = dup.matrix_parent_inverse.copy()
        while par is not None:
            world = par.matrix_basis @ pinv @ world
            pinv = par.matrix_parent_inverse.copy()
            par = par.parent
        dup.parent = None
        dup.matrix_basis = world
        mn, mx = obj_bounds(dup)
        T = mathutils.Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2]))
        dup.matrix_basis = T @ dup.matrix_basis
        by_name[o.name] = dup
    return by_name


def part_matrix(part):
    """The composite part's placement in Blender space, applied on top of an
    atom whose origin is already its bottom-centre."""
    ox, oy, oz = part["offset"]
    loc = gltf_to_blender((ox, oy, oz))
    scale = part.get("scale", (1, 1, 1))
    # glTF scale maps component-wise the same way as a vector: y<->z swapped.
    bscale = (scale[0], scale[2], scale[1])
    m = mathutils.Matrix.Translation(loc) @ mathutils.Matrix.Diagonal((bscale[0], bscale[1], bscale[2], 1.0))
    if part.get("rot"):
        # rotX in glTF space becomes rotX(-angle) under the y/z swap.
        rx = math.radians(-part["rot"][0])
        m = m @ mathutils.Matrix.Rotation(rx, 4, "X")
    return m


ATOM_FILE = {
    "pier_ramp": "Ramp",
    "pier_rail": "Rail",
    "pier_shield": "Shield",
    "pier_pillar_a": "Pillar A",
    "pier_pillar_b": "Pillar B",
}


def build(name, parts, post=None):
    # Start from a clean slate: both objects and collections, or a second build
    # in the same session keeps the previous molecule's collections (and Blender
    # renames a repeated `ref` to ref.001).
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)
    # Purge orphaned datablocks, or a second build in the same session keeps the
    # previous molecule's meshes and Blender renames the new ones (WATER_PLANE.001).
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)
    # Rule 1: exactly one asset root, named after the asset (Molecule_Bridge).
    root_coll = "Molecule_" + "".join(w.capitalize() for w in name.split("_"))
    world = bpy.data.collections.new(root_coll)
    bpy.context.scene.collection.children.link(world)
    # Every intended/excluded mesh goes in one folder...
    visual = bpy.data.collections.new("visual")
    world.children.link(visual)
    # ...and every collision proxy in another, so they can be hidden together.
    collision = bpy.data.collections.new("collision")
    world.children.link(collision)
    by_name = link_atoms()

    insts = []
    for i, part in enumerate(parts):
        src = by_name[ATOM_FILE[part["name"]]]
        clone = src.copy()  # linked-data duplicate: same mesh, own bottom-centre origin
        clone.data = src.data
        clone.name = f"{part['name']}_{i:02d}"
        visual.objects.link(clone)
        # Compose the part placement over the atom's own (bottom-centre-baked)
        # transform, so the atom keeps its authored orientation.
        clone.matrix_basis = part_matrix(part) @ src.matrix_basis
        insts.append((part, clone))
    if post:
        post(insts)
    bpy.context.view_layer.update()

    # Re-centre x/z on the bounds, bottom to z=0, so the molecule origin matches
    # the exported convention (bottom-centre).
    xs, zs, lows = [], [], []
    for _, o in insts:
        mn, mx = obj_bounds(o)
        xs += [mn[0], mx[0]]; zs += [mn[1], mx[1]]; lows.append(mn[2])
    T = mathutils.Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(zs) + max(zs)) / 2, -min(lows)))
    for _, o in insts:
        o.matrix_basis = T @ o.matrix_basis
    bpy.context.view_layer.update()

    # Collision is authored, not derived: the pier kit's 3 m pillar is a flat
    # panel whose two edges are the two stilts the boat collides with, so each
    # pillar part gets two slim `_Col` proxies (the old code's ±1.4 m pair). Edit
    # these volumes in Blender to adjust the collision.
    r = PILLAR_R
    for part, o in insts:
        if not part.get("collide", True) or not part["name"].startswith("pier_pillar"):
            continue
        mn, mx = obj_bounds(o)
        cx, cy = (mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2
        zmin, zmax = mn[2], mx[2]
        for sx in (-1.4, 1.4):
            mesh = bpy.data.meshes.new(f"{part['name']}_Col")
            verts = [(-r, -r, 0), (r, -r, 0), (r, r, 0), (-r, r, 0),
                     (-r, -r, zmax - zmin), (r, -r, zmax - zmin), (r, r, zmax - zmin), (-r, r, zmax - zmin)]
            faces = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
            mesh.from_pydata(verts, [], faces)
            mesh.update()
            proxy = bpy.data.objects.new(f"{part['name'].upper()}_{len(collision.objects)}_Col", mesh)
            collision.objects.link(proxy)
            proxy.location = (cx + sx, cy, zmin)

    deck = BASE + SLAB
    root = bpy.data.objects.new("MOLECULE", None)
    root.empty_display_type = "PLAIN_AXES"
    root["deck"] = round(deck, 4)
    visual.objects.link(root)

    # Water reference plane.
    mesh = bpy.data.meshes.new("WATER_PLANE")
    mesh.from_pydata([(-100, -100, 0), (100, -100, 0), (100, 100, 0), (-100, 100, 0)], [], [(0, 1, 2, 3)])
    mesh.update()
    ref = bpy.data.collections.new("ref")
    bpy.context.scene.collection.children.link(ref)
    water = bpy.data.objects.new("WATER_PLANE", mesh)
    water.display_type = "WIRE"; water.hide_render = True
    ref.objects.link(water)
    # Collision proxies are authoring/measurement geometry: not rendered in the
    # game (the client reads them for colliders only) and not silhouette-measured.
    collision.hide_render = True

    # Keep the linked atom paths relative, or opening the repo elsewhere (the
    # devcontainer mounts it at a different path) cannot resolve the atoms.
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(MOLS, name + ".blend"))
    print(f"{name}: {len(insts)} parts, {len(collision.objects)} colliders, deck={deck}", flush=True)


def main():
    os.makedirs(MOLS, exist_ok=True)
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name, parts, post in (("bridge", bridge_parts, None), ("flyover_bridge", flyover_parts, None), ("arch_bridge", arch_parts, arch_from_flyover)):
        if not only or name in only:
            build(name, parts(), post)


if __name__ == "__main__":
    main()
