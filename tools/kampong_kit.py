"""Mesh primitives and house parts for tools/build_kampong.py.

Authoring space is real metres, seen the way the game places a model: the walkable
deck is z = 0, the water is z = -2.5, +x is right and the *front* (the side the
walkway meets, or a Tambing's stair) faces -y. `MB.finish` converts to the pack's
model space (divided by PREFAB_SCALE, deck at 10.05, centred, foot at 0), which is
what every exporter and measurement tool expects.
"""

import math

import bpy
from mathutils import Matrix, Vector

SCALE = 0.85  # PREFAB_SCALE in shared/prefabs.ts
DECK = 10.05  # model-space height of every walkable deck
WATER = -2.5  # -DECK_Y
BED = -DECK * SCALE  # how deep the piles go: model-space foot 0

# Material name -> sRGB. The client keys its weathering (client/weather.ts) and the
# per-house paint on these names, so a colour here is only the default coat.
MATS = {
    "WallPaint": "#7fc4c4", "WallTimber": "#8d7c6a", "WallWhite": "#ece7dc",
    "RoofTin": "#7d3034", "RoofBlue": "#2f6da3", "RoofTeal": "#2b7d74", "RoofUnder": "#6b6259",
    "Trim": "#eee8d8", "TrimBlue": "#3a7fb0", "Pile": "#6a5444", "Concrete": "#a8a196",
    "Deck": "#9a7f63", "Beam": "#6f5846", "Glass": "#36505c", "Louvre": "#b9c6c8",
    "Door": "#6d4630", "RailWhite": "#e9e6da", "RailGreen": "#3f8f6f", "RailTeal": "#2f9aa0",
    "Metal": "#8b9094", "Dark": "#2b2c2e", "PipeBlue": "#2f6fb5", "PipeGrey": "#9a9c98",
    "Gold": "#d9a531", "Red": "#b8322a", "Yellow": "#e7b92f", "Green": "#3b7d3c",
    "Leaf": "#4c7d35", "Flower": "#d8387c", "Terracotta": "#a8603d", "Lamp": "#fff0c4",
    "ClothA": "#c9473f", "ClothB": "#3d6fae", "ClothC": "#efe6d2", "ClothD": "#d9a33a",
}


def lin(hexa):
    out = []
    for i in (1, 3, 5):
        c = int(hexa[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def material(name):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = lin(MATS[name])
        b.inputs["Roughness"].default_value = 0.85
        m.diffuse_color = lin(MATS[name])
    return m


class MB:
    """Accumulates flat-shaded faces, one material per face, plus boat colliders."""

    def __init__(self):
        self.v, self.f, self.m = [], [], []
        self.cols = []  # (x, y, half width): pillars the boat bumps
        self.front = None  # (x, y) where a walkway meets this model
        self.stair = None  # (lo xyz, hi xyz, width)

    # -- primitives ---------------------------------------------------------
    def face(self, pts, mat):
        i = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append(tuple(range(i, i + len(pts))))
        self.m.append(mat)

    def hexa(self, p, mat, top=None, bottom=None, skip=()):
        """Eight corners: 0-3 bottom (ccw from above), 4-7 top."""
        i = len(self.v)
        self.v += [tuple(q) for q in p]
        for name, idx in (("b", (3, 2, 1, 0)), ("t", (4, 5, 6, 7)), ("s0", (0, 1, 5, 4)), ("s1", (1, 2, 6, 5)), ("s2", (2, 3, 7, 6)), ("s3", (3, 0, 4, 7))):
            if name in skip:
                continue
            self.f.append(tuple(i + k for k in idx))
            self.m.append(top if name == "t" and top else bottom if name == "b" and bottom else mat)

    def box(self, x0, x1, y0, y1, z0, z1, mat, **kw):
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        z0, z1 = min(z0, z1), max(z0, z1)
        self.hexa([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], mat, **kw)

    def beam(self, a, b, w, h, mat, **kw):
        """A w x h bar from a to b (any direction)."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 0, 1)))
        side = Vector((1, 0, 0)) if side.length < 1e-4 else side.normalized()
        up = side.cross(d).normalized()
        s, u = side * (w / 2), up * (h / 2)
        # Corners ordered so 0-3 is the lower face, ccw from above.
        self.hexa([a - s - u, a + s - u, b + s - u, b - s - u, a - s + u, a + s + u, b + s + u, b - s + u], mat, **kw)

    def cyl(self, a, b, r0, r1, n, mat, caps=True, top=None):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        s = d.cross(Vector((0, 0, 1)))
        s = Vector((1, 0, 0)) if s.length < 1e-4 else s.normalized()
        u = d.cross(s)
        if abs(d.z) > 0.9:  # upright: keep the rings level so a leaning pile ends flat
            s, u = Vector((1, 0, 0)), Vector((0, math.copysign(1, d.z), 0))
        i = len(self.v)
        for c, r in ((a, r0), (b, r1)):
            for k in range(n):
                t = 2 * math.pi * k / n
                self.v.append(tuple(c + (s * math.cos(t) + u * math.sin(t)) * r))
        for k in range(n):
            j = (k + 1) % n
            self.f.append((i + k, i + j, i + n + j, i + n + k))
            self.m.append(mat)
        if caps:
            self.f.append(tuple(i + k for k in reversed(range(n))))
            self.f.append(tuple(i + n + k for k in range(n)))
            self.m += [mat, top or mat]

    def lathe(self, x, y, prof, n, mat):
        """Surface of revolution about the vertical through (x, y); prof = [(r, z)...] upward."""
        i = len(self.v)
        for r, z in prof:
            for k in range(n):
                t = 2 * math.pi * k / n
                self.v.append((x + r * math.cos(t), y + r * math.sin(t), z))
        for a in range(len(prof) - 1):
            for k in range(n):
                j = (k + 1) % n
                self.f.append((i + a * n + k, i + a * n + j, i + (a + 1) * n + j, i + (a + 1) * n + k))
                self.m.append(mat)

    def blob(self, x, y, z, r, mat, squash=0.8):
        self.lathe(x, y, [(0.02, z - r * squash), (r * 0.8, z - r * squash * 0.5), (r, z + r * squash * 0.1), (r * 0.6, z + r * squash * 0.7), (0.02, z + r * squash)], 6, mat)

    def text(self, s, size, mat, origin, x_axis=(1, 0, 0), z_axis=(0, 0, 1)):
        """Flat lettering centred on `origin`, reading along x_axis."""
        cu = bpy.data.curves.new("t", "FONT")
        cu.body, cu.size, cu.align_x, cu.align_y, cu.resolution_u = s, size, "CENTER", "CENTER", 1
        ob = bpy.data.objects.new("t", cu)
        bpy.context.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        o, xa, za = Vector(origin), Vector(x_axis), Vector(z_axis)
        i = len(self.v)
        self.v += [tuple(o + xa * v.co.x + za * v.co.y) for v in me.vertices]
        for p in me.polygons:
            self.f.append(tuple(i + k for k in p.vertices))
            self.m.append(mat)
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        bpy.data.meshes.remove(me)

    # -- structure ----------------------------------------------------------
    def pile(self, x, y, kind="timber", top=-0.2, col=True, r=0.13):
        if kind == "conc":
            self.box(x - 0.17, x + 0.17, y - 0.17, y + 0.17, BED, top, "Concrete", skip=("b", "t"))
        else:
            # Kampong piles lean: a hash of the position nudges the foot.
            j = math.sin(x * 12.9 + y * 78.2) * 0.13
            self.cyl((x + j, y - j, BED), (x, y, top), r * 1.1, r, 6, "Pile", caps=False)
        if col:
            self.cols.append((x, y, 0.17))

    def platform(self, x0, x1, y0, y1, kind="timber", step=3.1, planks=True, brace=True):
        """A floor on piles: deck slab at z = 0, joists, perimeter beam, piles, a few braces."""
        self.box(x0, x1, y0, y1, -0.09, 0, "Deck", bottom="Beam")
        for y in (y0 + 0.08, y1 - 0.08):
            self.box(x0, x1, y - 0.07, y + 0.07, -0.36, -0.09, "Concrete" if kind == "conc" else "Beam")
        for x in (x0 + 0.08, x1 - 0.08):
            self.box(x - 0.07, x + 0.07, y0, y1, -0.36, -0.09, "Concrete" if kind == "conc" else "Beam")
        nx, ny = max(1, round((x1 - x0 - 0.6) / step)), max(1, round((y1 - y0 - 0.6) / step))
        xs = [x0 + 0.3 + (x1 - x0 - 0.6) * i / nx for i in range(nx + 1)]
        ys = [y0 + 0.3 + (y1 - y0 - 0.6) * j / ny for j in range(ny + 1)]
        for y in ys[1:-1]:
            self.box(x0, x1, y - 0.06, y + 0.06, -0.3, -0.09, "Beam")
        for x in xs:
            for y in ys:
                self.pile(x, y, kind)
        if kind != "conc":
            # The dense forest of thinner secondary piles; too slim to stop a hull.
            for i in range(nx):
                for y in (ys[0], ys[-1]):
                    self.pile((xs[i] + xs[i + 1]) / 2, y, kind, col=False, r=0.085)
            for j in range(ny):
                for x in (xs[0], xs[-1]):
                    self.pile(x, (ys[j] + ys[j + 1]) / 2, kind, col=False, r=0.085)
            if brace:
                self.beam((xs[0], ys[0], WATER + 0.5), (xs[1], ys[0], -0.35), 0.07, 0.12, "Pile")
                self.beam((xs[-1], ys[-1], WATER + 0.5), (xs[-2], ys[-1], -0.35), 0.07, 0.12, "Pile")
        return xs, ys

    def gable(self, x0, x1, y0, y1, z, pitch, axis, mat="RoofTin", over=0.7, wall=None, trim="Trim", wall_ends=None):
        """Low corrugated gable over the rectangle. axis = the ridge direction. `z` is the
        wall-plate height; `wall` fills the gable triangles."""
        T = (lambda u, v, h: (u, v, h)) if axis == "y" else (lambda u, v, h: (v, u, h))
        a0, a1, b0, b1 = (x0, x1, y0, y1) if axis == "y" else (y0, y1, x0, x1)
        mid, hw = (a0 + a1) / 2, (a1 - a0) / 2
        rise, tn = hw * pitch, pitch
        top = z + rise
        e = over
        flip = axis != "y"
        for s in (-1, 1):
            lo, hi = mid + s * (hw + e), mid
            zl = z - e * tn
            th = 0.07
            c = [(lo, b0 - e, zl), (hi, b0 - e, top), (hi, b1 + e, top), (lo, b1 + e, zl)]
            if (s > 0) != flip:
                c = c[::-1]
            lowf = [T(u, v, h) for u, v, h in c]
            upf = [T(u, v, h + th) for u, v, h in c]
            self.hexa(lowf + upf, "RoofUnder", top=mat, bottom="RoofUnder")
            # Bargeboards along each gable edge and a fascia under the eave.
            for v in (b0 - e, b1 + e):
                self.beam(T(lo, v, zl + 0.0), T(hi, v, top + 0.0), 0.05, 0.22, trim)
            self.beam(T(lo, b0 - e, zl - 0.02), T(lo, b1 + e, zl - 0.02), 0.05, 0.16, trim)
        self.beam(T(mid, b0 - e, top + 0.08), T(mid, b1 + e, top + 0.08), 0.32, 0.06, mat)  # ridge cap
        if wall:
            for v, out in ((b0, -1), (b1, 1)):
                if wall_ends and out not in wall_ends:
                    continue
                tri = [T(a0, v, z - 0.05), T(a1, v, z - 0.05), T(mid, v, top)]
                self.face(tri if (out < 0) != flip else tri[::-1], wall)
                q = T(mid, v + out * 0.03, z + rise * 0.42)  # a vent
                w = [T(mid - 0.35, v + out * 0.03, z + rise * 0.25), T(mid + 0.35, v + out * 0.03, z + rise * 0.25), T(mid, v + out * 0.03, z + rise * 0.65)]
                self.face(w if (out < 0) != flip else w[::-1], "Dark")
                del q
        return top

    def hip(self, x0, x1, y0, y1, z, pitch, mat="RoofTin", over=0.8, trim="Trim"):
        """Hipped roof, ridge along the longer side (a pyramid when square)."""
        X0, X1, Y0, Y1 = x0 - over, x1 + over, y0 - over, y1 + over
        zl = z - over * pitch
        w, d = X1 - X0, Y1 - Y0
        h = min(w, d) / 2
        top = zl + h * pitch
        if w >= d:
            r0, r1 = (X0 + h, (Y0 + Y1) / 2, top), (X1 - h, (Y0 + Y1) / 2, top)
            self.face([(X0, Y0, zl), (X1, Y0, zl), r1, r0], mat)
            self.face([(X1, Y1, zl), (X0, Y1, zl), r0, r1], mat)
            self.face([(X1, Y0, zl), (X1, Y1, zl), r1], mat)
            self.face([(X0, Y1, zl), (X0, Y0, zl), r0], mat)
        else:
            r0, r1 = ((X0 + X1) / 2, Y0 + h, top), ((X0 + X1) / 2, Y1 - h, top)
            self.face([(X1, Y0, zl), (X1, Y1, zl), r1, r0], mat)
            self.face([(X0, Y1, zl), (X0, Y0, zl), r0, r1], mat)
            self.face([(X0, Y0, zl), (X1, Y0, zl), r0], mat)
            self.face([(X1, Y1, zl), (X0, Y1, zl), r1], mat)
        self.face([(X0, Y0, zl - 0.02), (X0, Y1, zl - 0.02), (X1, Y1, zl - 0.02), (X1, Y0, zl - 0.02)], "RoofUnder")
        for a, b in (((X0, Y0), (X1, Y0)), ((X1, Y0), (X1, Y1)), ((X1, Y1), (X0, Y1)), ((X0, Y1), (X0, Y0))):
            self.beam((*a, zl), (*b, zl), 0.05, 0.2, trim)
            c = min((r0, r1), key=lambda r: (r[0] - a[0]) ** 2 + (r[1] - a[1]) ** 2)
            self.beam((*a, zl + 0.03), (c[0], c[1], c[2] + 0.03), 0.2, 0.06, mat)
        if (Vector(r0) - Vector(r1)).length > 0.05:
            self.beam((r0[0], r0[1], r0[2] + 0.04), (r1[0], r1[1], r1[2] + 0.04), 0.3, 0.07, mat)
        return top

    def leanto(self, x0, x1, y_wall, y_eave, z_wall, z_eave, mat="RoofTin", trim="Trim", over=0.4):
        """A single-slope verandah roof from the wall down to its front (or back) eave."""
        X0, X1 = x0 - over, x1 + over
        c = [(X0, y_eave, z_eave), (X1, y_eave, z_eave), (X1, y_wall, z_wall), (X0, y_wall, z_wall)]
        if y_eave > y_wall:
            c = c[::-1]
        self.hexa(c + [(x, y, z + 0.06) for x, y, z in c], "RoofUnder", top=mat)
        self.beam((X0, y_eave, z_eave), (X1, y_eave, z_eave), 0.05, 0.18, trim)
        for x in (X0, X1):
            self.beam((x, y_eave, z_eave), (x, y_wall, z_wall), 0.05, 0.16, trim)

    # -- parts on a wall ----------------------------------------------------
    def on(self, face, rect, u, z, w, h, depth, mat, off=0.0):
        """A w x h panel standing `depth` proud of one face of the body rectangle."""
        x0, x1, y0, y1 = rect
        if face == "f":
            self.box(u - w / 2, u + w / 2, y0 - off - depth, y0 - off, z, z + h, mat, skip=("s2",))
        elif face == "b":
            self.box(u - w / 2, u + w / 2, y1 + off, y1 + off + depth, z, z + h, mat, skip=("s0",))
        elif face == "l":
            self.box(x0 - off - depth, x0 - off, u - w / 2, u + w / 2, z, z + h, mat, skip=("s1",))
        else:
            self.box(x1 + off, x1 + off + depth, u - w / 2, u + w / 2, z, z + h, mat, skip=("s3",))

    def window(self, face, rect, u, z=0.95, w=1.4, h=1.15, trim="Trim", hood=False):
        self.on(face, rect, u, z - 0.07, w + 0.2, h + 0.14, 0.04, trim)
        n = max(1, round(w / 0.7))
        pw = w / n
        for k in range(n):
            c = u - w / 2 + pw * (k + 0.5)
            self.on(face, rect, c, z, pw - 0.07, h, 0.02, "Glass", off=0.04)
            for j in range(3):  # louvre blades, the naco windows of every kampong house
                self.on(face, rect, c, z + h * (0.2 + 0.28 * j), pw - 0.07, 0.05, 0.035, "Louvre", off=0.04)
        if hood:
            self.on(face, rect, u, z + h + 0.12, w + 0.5, 0.06, 0.45, "RoofTin")

    def door(self, face, rect, u, w=0.95, h=2.05, trim="Trim", mat="Door"):
        self.on(face, rect, u, 0, w + 0.2, h + 0.1, 0.04, trim)
        self.on(face, rect, u, 0.02, w, h, 0.03, mat, off=0.04)
        self.on(face, rect, u, h * 0.55, w * 0.6, h * 0.3, 0.02, "Louvre", off=0.07)

    def rail(self, a, b, mat="RailWhite", h=1.0, step=0.42, post=1.8, base=0.0):
        """Balustrade from a to b (x, y), top rail, bottom rail, balusters, posts."""
        a, b = Vector((*a, base)), Vector((*b, base))
        n = (b - a).length
        if n < 0.2:
            return
        up = Vector((0, 0, 1))
        self.beam(a + up * h, b + up * h, 0.08, 0.07, mat)
        self.beam(a + up * 0.16, b + up * 0.16, 0.05, 0.05, mat)
        for k in range(max(1, round(n / post)) + 1):
            p = a.lerp(b, k / max(1, round(n / post)))
            self.box(p.x - 0.05, p.x + 0.05, p.y - 0.05, p.y + 0.05, base - 0.05, base + h + 0.05, mat)
        m = max(1, round(n / step))
        for k in range(1, m):
            p = a.lerp(b, k / m)
            self.box(p.x - 0.02, p.x + 0.02, p.y - 0.02, p.y + 0.02, base + 0.16, base + h, mat, skip=("t", "b"))

    # -- lived-in details ---------------------------------------------------
    def ac(self, face, rect, u, z=1.9):
        self.on(face, rect, u, z, 0.85, 0.6, 0.35, "PipeGrey", off=0.06)
        self.on(face, rect, u - 0.1, z + 0.08, 0.5, 0.44, 0.02, "Dark", off=0.41)

    def dish(self, x, y, z, yaw=0.6):
        self.cyl((x, y, z - 0.4), (x, y, z + 0.5), 0.03, 0.03, 5, "Metal")
        d = Vector((math.sin(yaw) * 0.8, -math.cos(yaw) * 0.8, 0.6)).normalized()
        c = Vector((x, y, z + 0.6))
        self.cyl(c, c + d * 0.14, 0.12, 0.5, 10, "PipeGrey", caps=False)
        self.cyl(c + d * 0.13, c, 0.5, 0.12, 10, "Louvre", caps=False)
        self.beam(c, c + d * 0.55, 0.03, 0.03, "Dark")

    def antenna(self, x, y, z, h=3.0):
        self.cyl((x, y, z), (x, y, z + h), 0.025, 0.02, 4, "Metal", caps=False)
        self.beam((x, y - 0.7, z + h), (x, y + 0.7, z + h), 0.025, 0.025, "Metal")
        for k in range(6):
            w = 0.5 - k * 0.05
            yy = y - 0.65 + k * 0.26
            self.beam((x - w, yy, z + h), (x + w, yy, z + h), 0.018, 0.018, "Metal")

    def tank(self, x, y, z=0.0, stand=1.6, mat="PipeBlue"):
        for sx in (-0.5, 0.5):
            for sy in (-0.5, 0.5):
                self.beam((x + sx, y + sy, z), (x + sx, y + sy, z + stand), 0.09, 0.09, "Beam")
        self.box(x - 0.65, x + 0.65, y - 0.65, y + 0.65, z + stand, z + stand + 0.08, "Beam")
        b = z + stand + 0.08
        self.lathe(x, y, [(0.55, b), (0.58, b + 0.4), (0.55, b + 0.45), (0.58, b + 0.9), (0.55, b + 0.95), (0.5, b + 1.15), (0.2, b + 1.3), (0.2, b + 1.36), (0.01, b + 1.36)], 12, mat)
        self.cyl((x + 0.6, y, z - 0.3), (x + 0.6, y, b + 0.2), 0.03, 0.03, 5, "PipeBlue", caps=False)

    def laundry(self, a, b, z=1.9):
        a, b = Vector((*a, z)), Vector((*b, z))
        self.beam(a, b, 0.015, 0.015, "Dark")
        for p in (a, b):
            self.beam(p - Vector((0, 0, z)), p, 0.05, 0.05, "Beam")
        n, d = max(2, int((b - a).length / 0.75)), (b - a).normalized()
        for k in range(n):
            c = a.lerp(b, (k + 0.5) / n)
            w, h = 0.27, 0.65 + 0.25 * ((k * 7) % 3) / 2
            m = ("ClothA", "ClothB", "ClothC", "ClothD")[(k * 3 + 1) % 4]
            q = [c - d * w, c + d * w, c + d * w * 0.92 - Vector((0, 0, h)), c - d * w * 0.92 - Vector((0, 0, h))]
            self.face(q, m)
            self.face(q[::-1], m)

    def pot(self, x, y, z=0.0, s=1.0, flower=True):
        self.lathe(x, y, [(0.13 * s, z), (0.2 * s, z + 0.3 * s), (0.17 * s, z + 0.3 * s)], 7, "Terracotta")
        self.blob(x, y, z + 0.52 * s, 0.3 * s, "Leaf")
        if flower:
            for k in range(4):
                t = k * 1.9 + x
                self.blob(x + 0.2 * s * math.cos(t), y + 0.2 * s * math.sin(t), z + (0.58 + 0.07 * k) * s, 0.11 * s, "Flower")

    def ladder(self, x, y, out=-1, w=0.8, along="y"):
        """A steep timber stair from the deck edge into the water."""
        T = (lambda a, b, z: (x + a, y + b * out, z)) if along == "y" else (lambda a, b, z: (x + b * out, y + a, z))
        for s in (-w / 2, w / 2):
            self.beam(T(s, 0, 0.05), T(s, 1.7, WATER - 0.7), 0.06, 0.2, "Pile")
        for k in range(1, 9):
            t = k / 8.5
            self.beam(T(-w / 2, 1.7 * t, 0.05 - (2.55 + 0.7) * t), T(w / 2, 1.7 * t, 0.05 - (2.55 + 0.7) * t), 0.2, 0.05, "Deck")

    def drain(self, x, y, z=0.4):
        """The PVC waste pipe every kitchen drops into the river, and the blue supply riser."""
        self.cyl((x, y, WATER - 0.3), (x, y, z), 0.055, 0.055, 6, "PipeGrey", caps=False)
        self.cyl((x + 0.25, y, -0.5), (x + 0.25, y, z + 0.5), 0.03, 0.03, 5, "PipeBlue", caps=False)
        self.box(x + 0.13, x + 0.37, y - 0.06, y + 0.06, z + 0.1, z + 0.35, "Metal")

    # -- output -------------------------------------------------------------
    def finish(self, blend_name, obj_name, collection, out_dir, centre=True, deck=True):
        """Write one atom/molecule .blend: root collection, _Col proxies, anchors, ref plane."""
        k = 1 / SCALE
        if centre:
            xs, ys = [v[0] for v in self.v], [v[1] for v in self.v]
            cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
            lo = min(v[2] for v in self.v)
            if deck and abs(lo - BED) > 1e-3:  # every stilted model shares the river bed
                raise ValueError(f"{obj_name}: foot at {lo}, wants {BED}")
        else:
            cx = cy = 0.0
        P = lambda x, y, z: ((x - cx) * k, (y - cy) * k, z * k + (DECK if centre else 0))  # noqa: E731

        bpy.ops.wm.read_factory_settings(use_empty=True)
        me = bpy.data.meshes.new(obj_name)
        names = sorted(set(self.m))
        for n in names:
            me.materials.append(material(n))
        me.from_pydata([P(*v) for v in self.v], [], self.f)
        me.polygons.foreach_set("material_index", [names.index(m) for m in self.m])
        me.update()
        root = bpy.data.collections.new(collection)
        bpy.context.scene.collection.children.link(root)
        ob = bpy.data.objects.new(obj_name, me)
        root.objects.link(ob)

        for i, (x, y, r) in enumerate(self.cols):
            c = MB()
            c.box(x - r, x + r, y - r, y + r, BED, 0, "Pile")
            cm = bpy.data.meshes.new(f"{obj_name}_{i}_Col")
            cm.from_pydata([P(*v) for v in c.v], [], c.f)
            co = bpy.data.objects.new(cm.name, cm)
            co.display_type = "WIRE"
            co.hide_render = True
            root.objects.link(co)

        def anchor(name, **props):
            e = bpy.data.objects.new(name, None)
            e.empty_display_size = 0.5
            root.objects.link(e)
            for key, val in props.items():
                e[key] = val
            return e

        # Anchor positions are glTF space (x, up, -y), which is what measure_models reads.
        g = lambda p: [round(c, 4) for c in (P(*p)[0], P(*p)[2], -P(*p)[1])]  # noqa: E731
        if deck:
            anchor("MOLECULE", deck=DECK)
        if self.front:
            anchor("RECEIVER", at=g((*self.front, 0)))
        if self.stair:
            lo_, hi_, w = self.stair
            anchor("STAIR", at=g(lo_), width=w * k)
            anchor("STAIR_HI", at=g(hi_), width=w * k)

        ref = bpy.data.collections.new("ref")
        bpy.context.scene.collection.children.link(ref)
        wp = bpy.data.meshes.new("WATER_PLANE")
        z = P(0, 0, WATER)[2]
        wp.from_pydata([(-20, -20, z), (20, -20, z), (20, 20, z), (-20, 20, z)], [], [(0, 1, 2, 3)])
        wo = bpy.data.objects.new("WATER_PLANE", wp)
        wo.display_type = "WIRE"
        wo.hide_render = True
        ref.objects.link(wo)

        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=f"{out_dir}/{blend_name}")
        print(f"{obj_name:14s} {sum(len(f) - 2 for f in self.f):6d} tris  {len(self.cols):3d} colliders", flush=True)


def matrix(x, y, z, yaw, s=SCALE):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Scale(s, 4)
