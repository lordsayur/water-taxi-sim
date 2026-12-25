"""Generate the Kampong Ayer kit: every building, jetty, walkway, footbridge and pole.

Run:  blender --background --factory-startup --python tools/build_kampong.py [-- name ...]

Writes assets/blender/atoms/*.blend and assets/blender/molecules/*.blend in the
conventions the exporters read (one root collection, `_Col` colliders, MOLECULE /
RECEIVER / STAIR anchors). Names on the command line limit the run (`-- house_a pole`).
Afterwards: `npm run assets:models`, then the layout (tools/design_villages.ts and
tools/build_villages.py), then `npm run assets:world assets:scenes`.

Editing an atom by hand in Blender works too, but re-running this overwrites it.

What the shapes follow (photographs of Kampong Ayer): low-pitched corrugated gables in
maroon, green, blue and rust; painted lap-board or bare weathered timber walls with
louvred windows; a verandah on the walkway side with balusters and flower pots; a close
forest of leaning timber piles (square concrete ones under the newer resettlement
houses); a ladder into the water, drain and supply pipes, tanks, dishes and laundry.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kampong_kit import BED, MB, WATER  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATOMS = os.path.join(ROOT, "assets", "blender", "atoms")
MOLS = os.path.join(ROOT, "assets", "blender", "molecules")

HALF_W = 1.275  # half a walkway's width, metres (tools/design_villages.ts)
SPAN = 5.1  # one walkway piece


def shell(b, rect, h, wall, z=0.0):
    x0, x1, y0, y1 = rect
    b.box(x0, x1, y0, y1, z, z + h, wall, skip=("t", "b"))
    b.box(x0 - 0.02, x1 + 0.02, y0 - 0.02, y1 + 0.02, z, z + 0.14, "Beam", skip=("t", "b"))
    for x in (x0, x1):  # corner boards
        for y in (y0, y1):
            b.box(x - 0.07, x + 0.07, y - 0.07, y + 0.07, z, z + h, "Trim", skip=("t", "b"))


def posts(b, xs, y, h, mat="Trim", z=0.0):
    for x in xs:
        b.box(x - 0.06, x + 0.06, y - 0.06, y + 0.06, z, z + h, mat, skip=("t", "b"))


def front_rail(b, x0, x1, y, y_wall, mat, gap=0.95, at=0.0):
    """Verandah balustrade with a way in where the gangway lands."""
    b.rail((x0, y), (at - gap, y), mat)
    b.rail((at + gap, y), (x1, y), mat)
    b.rail((x0, y), (x0, y_wall), mat)
    b.rail((x1, y), (x1, y_wall), mat)


# --- houses -----------------------------------------------------------------

def house_a():
    """Gable-fronted painted house, full verandah: the commonest shape on the river."""
    b = MB()
    w, d, v, h = 4.3, 9.5, 2.3, 2.75
    r = (-w, w, 0, d)
    b.platform(-w, w, -v, d)
    shell(b, r, h, "WallPaint")
    b.gable(-w, w, 0, d, h, 0.36, "y", wall="WallPaint", over=0.6)
    b.leanto(-w, w, 0.0, -v - 0.45, h - 0.12, h - 0.75)
    posts(b, (-w + 0.1, -1.4, 1.4, w - 0.1), -v + 0.1, h - 0.65)
    front_rail(b, -w + 0.1, w - 0.1, -v + 0.1, 0, "RailWhite")
    b.door("f", r, 0)
    for u in (-2.7, 2.7):
        b.window("f", r, u, w=1.6)
    for u in (2, 5, 8):
        b.window("l", r, u)
        b.window("r", r, u)
    b.window("b", r, 1.5)
    for x in (-3.7, -3.0, -2.3, 2.3, 3.0, 3.7):
        b.pot(x, -v + 0.4)
    b.ac("r", r, 3.5)
    b.ladder(-w + 1, d, 1)
    b.drain(w - 0.6, d + 0.1)
    b.antenna(1.5, 6.5, h + 1.0)
    b.front = (0, -v)
    return b


def house_b():
    """Small house, ridge along the walkway, bare weathered boards."""
    b = MB()
    w, d, v, h = 3.9, 7.0, 1.8, 2.5
    r = (-w, w, 0, d)
    b.platform(-w, w, -v, d + 1.6)
    shell(b, r, h, "WallTimber")
    b.gable(-w, w, 0, d, h, 0.42, "x", wall="WallTimber", over=0.55)
    b.leanto(-w, w, 0.02, -v - 0.4, h - 0.32, h - 0.75, over=0.5)
    posts(b, (-w + 0.1, -1.1, 1.1, w - 0.1), -v + 0.1, h - 0.7, "Beam")
    front_rail(b, -w + 0.1, w - 0.1, -v + 0.1, 0, "Beam")
    b.door("f", r, 0, mat="Green")
    b.window("f", r, -2.4, w=1.4, trim="TrimBlue")
    b.window("f", r, 2.4, w=1.4, trim="TrimBlue")
    for u in (1.8, 5.2):
        b.window("l", r, u, trim="TrimBlue")
        b.window("r", r, u, trim="TrimBlue")
    b.laundry((-w + 0.3, d + 1.1), (w - 1.6, d + 1.1))
    b.ladder(w - 0.8, d + 1.6, 1)
    b.drain(-w + 0.6, d + 0.1)
    b.pot(-3.2, -v + 0.4)
    b.pot(3.2, -v + 0.4, flower=False)
    b.front = (0, -v)
    return b


def house_c():
    """L-plan: a long range with a gabled wing pushed out to the walkway."""
    b = MB()
    v, h = 2.4, 2.8
    main, wing = (-5.6, 5.6, 0.6, 8.6), (1.2, 5.6, -v + 0.2, 0.8)
    b.platform(-5.6, 5.6, -v, 8.6)
    shell(b, main, h, "WallPaint")
    shell(b, wing, h, "WallPaint")
    b.gable(-5.6, 5.6, 0.6, 8.6, h, 0.36, "x", wall="WallPaint", over=0.6)
    b.gable(1.2, 5.6, -v + 0.2, 4.0, h + 0.02, 0.42, "y", wall="WallPaint", over=0.5, wall_ends=(-1,))
    b.leanto(-5.6, 1.0, 0.6, -v - 0.4, h - 0.18, h - 0.7, over=0.1)
    posts(b, (-5.5, -3.3, -1.1, 0.95), -v + 0.1, h - 0.65)
    front_rail(b, -5.5, 1.1, -v + 0.1, 0.6, "RailTeal", at=-0.4)
    b.door("f", main, -0.4)
    b.window("f", main, -3.4, w=2.1)
    b.window("f", wing, 3.4, w=2.1, hood=True)
    for u in (2.6, 6.4):
        b.window("l", main, u)
        b.window("r", main, u)
    b.window("b", main, -3)
    b.window("b", main, 2)
    b.ac("r", main, 4.4)
    b.dish(-4.6, -v + 0.5, 0.9)
    for x in (-4.9, -4.2, -2.2):
        b.pot(x, -v + 0.4)
    b.ladder(-4.4, 8.6, 1)
    b.drain(4.6, 8.7)
    b.front = (-0.4, -v)
    return b


def house_d():
    """Deep house of two joined roofs: the front rooms and the kitchen behind."""
    b = MB()
    w, v, h = 4.0, 2.0, 2.7
    r, k = (-w, w, 0, 8.0), (-w + 0.6, w - 0.4, 8.0, 12.2)
    b.platform(-w, w, -v, 13.4)
    shell(b, r, h, "WallPaint")
    shell(b, k, h - 0.4, "WallTimber")
    b.gable(-w, w, 0, 8.0, h, 0.4, "x", wall="WallPaint", over=0.6)
    b.gable(k[0], k[1], 8.6, 12.2, h - 0.42, 0.34, "x", wall="WallTimber", over=0.45)
    b.leanto(-w, w, 0.02, -v - 0.4, h - 0.3, h - 0.78, over=0.5)
    posts(b, (-w + 0.1, -1.3, 1.3, w - 0.1), -v + 0.1, h - 0.72)
    front_rail(b, -w + 0.1, w - 0.1, -v + 0.1, 0, "RailWhite")
    b.door("f", r, 0)
    b.window("f", r, -2.5, w=1.5)
    b.window("f", r, 2.5, w=1.5)
    for u in (2.0, 5.6):
        b.window("l", r, u)
        b.window("r", r, u)
    b.window("l", k, 10, w=1.0, h=0.8)
    b.window("r", k, 10, w=1.0, h=0.8)
    b.door("b", k, 1.8, h=1.95, mat="TrimBlue")
    b.rail((-w + 0.1, 13.3), (1.6, 13.3), "Beam")
    b.tank(-w + 0.75, 12.95 - 0.1, stand=0.9)
    b.laundry((0.2, 12.9), (w - 0.2, 12.9))
    b.ladder(2.6, 13.4, 1)
    b.drain(k[1] - 0.5, 12.32)
    b.antenna(-2, 4, h + 1.2, 2.6)
    b.pot(-3.4, -v + 0.4)
    b.pot(3.4, -v + 0.4)
    b.front = (0, -v)
    return b


def house_e():
    """Resettlement house: two storeys, concrete piles, hipped roof, balcony."""
    b = MB()
    w, d, v, h = 4.6, 9.4, 2.4, 2.8
    r = (-w, w, 0, d)
    b.platform(-w, w, -v, d, "conc", step=3.4)
    shell(b, r, h, "WallPaint")
    shell(b, r, h, "WallPaint", z=h)
    b.box(-w - 0.08, w + 0.08, -v, 0, h - 0.1, h + 0.08, "Trim")  # balcony slab
    b.box(-w - 0.05, w + 0.05, -0.05, d + 0.05, h - 0.06, h + 0.06, "Trim", skip=("t", "b"))
    b.hip(-w, w, -v, d, 2 * h + 0.1, 0.42, over=0.75)
    posts(b, (-w + 0.12, -1.5, 1.5, w - 0.12), -v + 0.12, 2 * h, "WallWhite")
    front_rail(b, -w + 0.1, w - 0.1, -v + 0.1, 0, "RailWhite")
    b.rail((-w + 0.1, -v + 0.1), (w - 0.1, -v + 0.1), "RailWhite", base=h + 0.08)
    for s in (-1, 1):
        b.rail((s * (w - 0.1), -v + 0.1), (s * (w - 0.1), 0), "RailWhite", base=h + 0.08)
    b.door("f", r, 0, w=1.5)
    b.window("f", r, -2.9, w=2.1)
    b.window("f", r, 2.9, w=2.1)
    for u in (-2.9, 0, 2.9):
        b.window("f", r, u, z=h + 0.75, w=2.1 if u else 1.4, h=1.4)
    for zz in (0.95, h + 0.95):
        for u in (1.8, 4.7, 7.6):
            b.window("l", r, u, z=zz)
            b.window("r", r, u, z=zz)
        b.window("b", r, -2, z=zz)
        b.window("b", r, 2, z=zz)
    b.ac("r", r, 3.2, 1.9)
    b.ac("r", r, 3.2, h + 1.9)
    b.ac("l", r, 6.2, h + 1.9)
    for x in (-4, 4):
        b.pot(x, -v + 0.45, s=1.2)
    b.drain(w - 0.6, d + 0.1, 3.0)
    b.ladder(-w + 1.2, d, 1)
    b.front = (0, -v)
    return b


def house_f():
    """The old one: patched boards, a rust-streaked roof, a side deck full of life."""
    b = MB()
    w, d, v, h = 3.6, 7.4, 1.6, 2.45
    r = (-w, w, 0, d)
    b.platform(-w - 2.3, w, -v, d)
    shell(b, r, h, "WallTimber")
    b.gable(-w, w, 0, d, h, 0.34, "y", wall="WallTimber", over=0.55, trim="Beam")
    b.leanto(-w, w, 0.0, -v - 0.35, h - 0.1, h - 0.55, trim="Beam", over=0.3)
    posts(b, (-w + 0.1, w - 0.1), -v + 0.1, h - 0.55, "Beam")
    b.rail((1.0, -v + 0.1), (w - 0.1, -v + 0.1), "Beam")
    b.on("l", r, 2.6, 0.5, 2.2, 1.6, 0.03, "PipeGrey")  # a patch of zinc
    b.on("f", r, 2.4, 0.3, 1.4, 1.9, 0.03, "WallPaint")
    b.door("f", r, 0, mat="Red")
    b.window("f", r, -2.2, w=1.3, trim="TrimBlue")
    b.window("r", r, 2, trim="TrimBlue")
    b.window("r", r, 5.2, trim="TrimBlue")
    b.window("l", r, 5.6, trim="TrimBlue")
    b.laundry((-w - 1.9, 0.4), (-w - 1.9, 5.6))
    b.rail((-w - 2.2, -v + 0.1), (-w - 2.2, d - 0.1), "Beam", step=1.2)
    for i, (x, y) in enumerate(((-w - 0.6, 6.7), (-w - 1.3, 6.8))):  # water drums
        b.cyl((x, y, 0), (x, y, 0.9), 0.3, 0.3, 9, ("PipeBlue", "Red")[i], top="Dark")
    b.ladder(-w - 2.3, 2.6, -1, along="x")
    b.antenna(-1.6, 5, h + 0.6, 3.6)
    b.drain(w - 0.5, d + 0.1)
    b.front = (0, -v)
    return b


def house_g():
    """Modern bungalow: twin gables, concrete piles, pastel render."""
    b = MB()
    v, h, d = 2.3, 2.9, 8.8
    r = (-5.2, 5.2, 0, d)
    b.platform(-5.2, 5.2, -v, d, "conc", step=3.4)
    shell(b, r, h, "WallPaint")
    b.gable(-5.2, 5.2, 0, d, h, 0.4, "x", wall="WallPaint", over=0.65)
    for s in (-1, 1):  # two cross gables face the walkway
        c = s * 3.3
        b.gable(c - 1.9, c + 1.9, -v + 0.3, 3.2, h + 0.03, 0.55, "y", wall="WallWhite", over=0.35, wall_ends=(-1,))
        posts(b, (c - 1.8, c + 1.8), -v + 0.35, h + 0.1, "WallWhite")
        b.window("f", r, c, w=2.4, h=1.5, z=0.7)
    b.leanto(-1.5, 1.5, 0.3, -v - 0.2, h + 0.1, h - 0.5, over=0.0)
    front_rail(b, -5.1, 5.1, -v + 0.1, 0, "RailWhite", gap=1.2)
    b.door("f", r, 0, w=1.5)
    for u in (2, 4.6, 7.2):
        b.window("l", r, u)
        b.window("r", r, u)
    b.ac("l", r, 3.3)
    b.ac("r", r, 5.9)
    b.dish(4.4, 7.5, h + 1.1, 1.0)
    b.window("b", r, -2)
    b.window("b", r, 2)
    for x in (-4.6, -3.9, 3.9, 4.6):
        b.pot(x, -v + 0.4, s=1.1)
    b.drain(4, d + 0.1)
    b.ladder(-3.6, d, 1)
    b.front = (0, -v)
    return b


def house_h():
    """Side-verandah house with a water tank and a boat landing of its own."""
    b = MB()
    h, v, d = 2.7, 1.2, 9.0
    r = (-4.6, 1.8, 0, d)
    b.platform(-4.6, 4.4, -v, d)
    shell(b, r, h, "WallPaint")
    b.gable(-4.6, 4.3, 0, d, h, 0.3, "y", wall="WallPaint", over=0.6, wall_ends=(-1, 1))
    b.box(1.8, 4.3, -0.03, 0.03, h - 0.3, h, "Trim")
    b.box(1.8, 4.3, d - 0.03, d + 0.03, h - 0.3, h, "Trim")
    posts(b, (4.25,), 0.1, h)
    posts(b, (4.25,), 3.0, h)
    posts(b, (4.25,), 6.0, h)
    posts(b, (4.25,), d - 0.1, h)
    b.rail((4.25, 0.1), (4.25, 6.0), "RailGreen")
    b.rail((-4.5, -v + 0.1), (2.0, -v + 0.1), "RailGreen")
    b.door("r", r, 1.8)
    b.window("r", r, 4.4, w=1.5)
    b.window("r", r, 7.0, w=1.5)
    b.window("f", r, -3.0, w=1.6, hood=True)
    b.window("f", r, 0.2, w=1.6, hood=True)
    for u in (2, 5, 8):
        b.window("l", r, u)
    b.window("b", r, -1.4)
    b.tank(3.4, 7.9, stand=1.0, mat="Dark")
    b.box(2.2, 2.7, 3.4, 5.4, 0.35, 0.42, "Deck")  # bench
    for y in (3.6, 5.2):
        b.box(2.25, 2.65, y - 0.05, y + 0.05, 0, 0.35, "Beam")
    for y in (0.7, 1.4, 5.2):
        b.pot(3.85, y)
    b.ladder(4.4, 6.9, 1, along="x")
    b.ac("l", r, 3.5)
    b.drain(-4.0, d + 0.1)
    b.front = (3.1, -v)
    return b


# --- landmarks of village life ----------------------------------------------

def flag(b, x, y, z0, h=8.0):
    b.cyl((x, y, z0), (x, y, z0 + h), 0.05, 0.035, 6, "RailWhite")
    b.blob(x, y, z0 + h, 0.08, "Gold")
    t, W, H = z0 + h - 0.15, 1.9, 0.95
    # Brunei's flag: yellow, with a white band over a black one on the diagonal.
    for s, e in ((-1, 0.0), (1, 0.0)):
        q = [(x, y, t), (x + W, y, t), (x + W, y, t - H), (x, y, t - H)]
        b.face(q if s > 0 else q[::-1], "Yellow")
        for mat, a0, a1 in (("RailWhite", 0.0, 0.32), ("Dark", 0.32, 0.56)):
            p = [(x, y + s * 0.012, t - H * a0), (x + W, y + s * 0.012, t - H * (a0 + 0.44)), (x + W, y + s * 0.012, t - H * (a1 + 0.44)), (x, y + s * 0.012, t - H * a1)]
            b.face(p if s > 0 else p[::-1], mat)
        del e


def school():
    """Two-storey water-village school: open corridors, blue roof, flagpole."""
    b = MB()
    w, d, v, h = 12.5, 8.0, 2.4, 3.0
    r = (-w, w, 0, d)
    b.platform(-w, w, -v - 3.2, d, "conc", step=4.1)
    for z in (0, h):
        shell(b, r, h, "WallWhite", z)
        for k in range(5):
            c = -10 + k * 5
            b.window("f", r, c + 0.7, z=z + 0.95, w=2.8, trim="TrimBlue")
            b.on("f", r, c - 1.5, z + 0.02, 0.95, 2.1, 0.06, "TrimBlue")
            b.window("b", r, c, z=z + 0.95, w=2.8, trim="TrimBlue")
    b.box(-w, w, -v, 0, h - 0.12, h + 0.06, "Trim")
    xs = [-w + 0.15 + (2 * w - 0.3) * k / 6 for k in range(7)]
    posts(b, xs, -v + 0.1, 2 * h, "TrimBlue")
    b.rail((-w + 0.1, -v + 0.1), (w - 0.1, -v + 0.1), "RailWhite", base=h + 0.06, step=0.6)
    b.gable(-w, w, -v, d, 2 * h + 0.05, 0.36, "x", "RoofBlue", wall="WallWhite", over=0.7)
    b.box(-4.2, 4.2, -v - 0.1, -v - 0.02, h - 0.75, h + 0.05, "TrimBlue")
    b.text("SEKOLAH RENDAH KAMPONG AYER", 0.42, "RailWhite", (0, -v - 0.13, h - 0.36))
    y = -v - 3.1
    b.rail((-w + 0.1, y), (-1.6, y), "RailWhite", step=0.7)
    b.rail((1.6, y), (w - 0.1, y), "RailWhite", step=0.7)
    flag(b, 6.5, -v - 2.2, 0)
    for x in (-10, -8, -6, 10):
        b.pot(x, y + 0.5, s=1.3)
    b.drain(w - 1, d + 0.1, 5)
    b.front = (0, -v - 3.2)
    return b


def dome(b, x, y, z, r, mat="Gold", finial=True):
    b.lathe(x, y, [(r * 0.86, z), (r * 0.99, z + r * 0.25), (r * 1.02, z + r * 0.5), (r * 0.9, z + r * 0.88), (r * 0.6, z + r * 1.25), (r * 0.25, z + r * 1.52), (r * 0.06, z + r * 1.75), (0.01, z + r * 2.0)], 16, mat)
    if finial:
        b.cyl((x, y, z + r * 1.9), (x, y, z + r * 2.5), 0.03, 0.02, 5, mat)
        b.blob(x, y, z + r * 2.2, 0.09, mat)


def masjid():
    """Village mosque: white walls, arched windows, golden dome, one minaret."""
    b = MB()
    w, d, v, h = 6.2, 11.5, 2.6, 4.0
    r = (-w, w, 0, d)
    b.platform(-w - 1.0, w + 1.0, -v, d + 0.8, "conc", step=3.7)
    shell(b, r, h, "WallWhite")
    b.hip(-w, w, 0, d, h, 0.42, "RoofTeal", over=0.9)
    b.box(-2.6, 2.6, d / 2 - 2.6, d / 2 + 2.6, h + 0.9, h + 2.6, "WallWhite")
    b.cyl((0, d / 2, h + 2.6), (0, d / 2, h + 3.3), 2.0, 2.0, 16, "WallWhite")
    dome(b, 0, d / 2, h + 3.3, 2.1)

    def arch(face, u, z=0.5, ww=1.1, hh=1.9):
        b.on(face, r, u, z, ww + 0.24, hh + 0.12, 0.05, "Trim")
        b.on(face, r, u, z, ww, hh, 0.03, "Glass", off=0.05)
        x0, x1, y0, y1 = r
        for rr, off, mat in ((ww / 2 + 0.12, 0.05, "Trim"), (ww / 2, 0.09, "Glass")):
            import math
            pts = [(rr * math.cos(t * math.pi / 8), rr * 1.25 * math.sin(t * math.pi / 8)) for t in range(9)]
            if face in "fb":
                yy = y0 - off if face == "f" else y1 + off
                q = [(u + a, yy, z + hh + c) for a, c in pts]
                b.face(q if face == "f" else q[::-1], mat)
            else:
                xx = x0 - off if face == "l" else x1 + off
                q = [(xx, u + a, z + hh + c) for a, c in pts]
                b.face(q if face == "r" else q[::-1], mat)

    for u in (-4.5, -2.7, 2.7, 4.5):
        arch("f", u)
        arch("b", u)
    for u in (1.6, 4.3, 7.0, 9.7):
        arch("l", u)
        arch("r", u)
    arch("f", 0, 0.02, 1.7, 2.3)
    # Porch: a small teal gable on four columns.
    b.gable(-2.2, 2.2, -v + 0.4, 1.2, h - 0.7, 0.6, "y", "RoofTeal", wall="WallWhite", over=0.35, wall_ends=(-1,))
    posts(b, (-2.1, 2.1), -v + 0.5, h - 0.65, "WallWhite")
    # Minaret.
    mx, my = w - 0.6, 0.2 - v / 2
    b.cyl((mx, my, 0), (mx, my, 9.0), 0.72, 0.6, 8, "WallWhite")
    b.cyl((mx, my, 9.0), (mx, my, 9.3), 1.0, 1.0, 8, "Trim")
    b.cyl((mx, my, 9.3), (mx, my, 10.6), 0.45, 0.45, 8, "WallWhite")
    b.cyl((mx, my, 10.6), (mx, my, 10.75), 0.75, 0.75, 8, "Trim")
    dome(b, mx, my, 10.75, 0.55)
    b.rail((-w - 0.9, -v + 0.1), (-1.6, -v + 0.1), "RailWhite")
    b.rail((1.6, -v + 0.1), (w - 1.5, -v + 0.1), "RailWhite")
    b.drain(w - 1, d + 0.1, 2)
    b.front = (0, -v)
    return b


def table(b, x, y):
    b.cyl((x, y, 0), (x, y, 0.72), 0.05, 0.05, 6, "Metal")
    b.cyl((x, y, 0.72), (x, y, 0.77), 0.5, 0.5, 10, "Red")
    for dx, dy in ((0.8, 0), (-0.8, 0), (0, 0.8), (0, -0.8)):
        b.box(x + dx - 0.18, x + dx + 0.18, y + dy - 0.18, y + dy + 0.18, 0.05, 0.45, "PipeBlue")


def restaurant():
    """Open-sided river restaurant on the water, kitchen at the back."""
    b = MB()
    w, h = 6.5, 3.1
    b.platform(-w, w, -2.2, 12.0)
    k = (-w + 0.3, w - 0.3, 8.6, 11.8)
    shell(b, k, 2.6, "WallTimber")
    posts(b, (-w + 0.2, -2.2, 2.2, w - 0.2), -0.3, h, "Beam")
    posts(b, (-w + 0.2, w - 0.2), 4.2, h, "Beam")
    b.hip(-w, w, -0.4, 9.0, h, 0.55, over=0.9, trim="Yellow")
    b.leanto(-w, w, 8.9, 12.4, 2.95, 2.4, over=0.2)
    b.box(-2.7, 2.7, -1.42, -1.32, 2.35, 3.15, "Red")
    b.text("RESTORAN", 0.66, "RailWhite", (0, -1.45, 2.75))
    for x in (-4.4, 0, 4.4):
        for y in (1.4, 4.4):
            if x or y > 2:
                table(b, x, y)
    b.box(-3, 3, 7.5, 8.1, 0, 1.0, "Door")
    b.box(-3.1, 3.1, 7.4, 8.2, 1.0, 1.06, "Trim")
    b.door("f", k, 4.4)
    for s in (-1, 1):
        b.rail((s * (w - 0.1), -2.1), (s * (w - 0.1), 8.6), "RailGreen", step=0.6)
    b.rail((-w + 0.1, -2.1), (-1.2, -2.1), "RailGreen", step=0.6)
    b.rail((1.2, -2.1), (w - 0.1, -2.1), "RailGreen", step=0.6)
    for x in (-5.8, -5.0, 5.0, 5.8):
        b.pot(x, -1.6, s=1.2)
    b.tank(-w + 0.9, 11.1, 0, 2.7)
    b.drain(4, 12.1)
    b.ladder(0, 12.0, 1, w=1.2)
    b.front = (0, -2.2)
    return b


def kedai():
    """Kedai runcit: the corner shop, shutters up, stock on the deck."""
    b = MB()
    w, d, v, h = 3.6, 6.2, 2.2, 2.8
    r = (-w, w, 0, d)
    b.platform(-w, w, -v, d)
    shell(b, r, h, "WallPaint")
    b.gable(-w, w, 0, d, h, 0.34, "x", wall="WallPaint", over=0.5)
    b.leanto(-w, w, 0.0, -v + 0.1, h - 0.2, h - 0.65, "RoofBlue", over=0.1)
    posts(b, (-w + 0.1, w - 0.1), -v + 0.3, h - 0.6)
    b.on("f", r, 0.9, 0.0, 4.6, 2.1, 0.03, "Dark")  # open shopfront
    for z in (0.5, 1.0, 1.5):  # shelves of goods
        for i in range(9):
            b.on("f", r, -1.1 + i * 0.5, z, 0.36, 0.3, 0.06, ("ClothA", "ClothB", "Yellow", "ClothC", "Green")[(i * 2 + int(z * 2)) % 5], off=0.03)
    b.on("f", r, 0, h - 0.18, 5.0, 0.72, 0.08, "Yellow", off=0.1)
    b.text("KEDAI RUNCIT", 0.5, "Red", (0, -0.2, h + 0.18))
    for i in range(3):  # gas bottles
        x = -w + 0.4 + i * 0.42
        b.cyl((x, -0.4, 0), (x, -0.4, 0.62), 0.17, 0.17, 8, "Green")
        b.cyl((x, -0.4, 0.62), (x, -0.4, 0.75), 0.08, 0.08, 6, "Metal")
    b.box(2.3, 3.2, -1.2, -0.5, 0, 0.9, "PipeBlue")  # ice box
    b.window("l", r, 3)
    b.window("r", r, 3)
    b.ladder(-2, d, 1)
    b.drain(3, d + 0.1)
    b.front = (0, -v)
    return b


def bomba():
    """The fire station that floats its engines: red doors on the water."""
    b = MB()
    w, d, v, h = 6.0, 9.0, 2.4, 3.4
    r = (-w, w, 0, d)
    b.platform(-w, w, -v, d, "conc", step=3.8)
    shell(b, r, h, "WallWhite")
    b.box(-w - 0.03, w + 0.03, -0.03, d + 0.03, h - 0.65, h - 0.2, "Red", skip=("t", "b"))
    b.hip(-w, w, -v + 0.4, d, h, 0.4, "RoofTin", over=0.6)
    for u in (-3.6, 3.6):
        b.on("f", r, u, 0.02, 3.0, 2.5, 0.05, "Red")
        for j in range(4):
            b.on("f", r, u, 0.4 + j * 0.55, 2.8, 0.05, 0.03, "RailWhite", off=0.05)
    b.door("f", r, 0, w=1.3)
    posts(b, (-w + 0.2, -1.6, 1.6, w - 0.2), -v + 0.5, h, "WallWhite")
    b.box(-2.0, 2.0, -v - 0.1, -v, h - 0.95, h - 0.2, "Red")
    b.text("BOMBA", 0.62, "RailWhite", (0, -v - 0.13, h - 0.58))
    t = 9.6  # hose-drying tower
    b.box(3.4, 5.6, d - 2.6, d - 0.4, h, t, "WallWhite")
    b.hip(3.4, 5.6, d - 2.6, d - 0.4, t, 0.6, "RoofTin", over=0.3)
    b.box(3.37, 5.63, d - 2.63, d - 0.37, t - 1.0, t - 0.5, "Red", skip=("t", "b"))
    for u in (2, 4.5, 7):
        b.window("l", r, u)
        b.window("r", r, u)
    flag(b, -5.4, -v + 0.4, 0, 9)
    b.drain(0, d + 0.1)
    b.ladder(-3, d, 1, w=1.4)
    b.front = (0, -v)
    return b


def tower():
    """The gallery's lookout tower: steel frame, four landings, a glazed cabin."""
    b = MB()
    w = 2.9
    b.platform(-w - 1.2, w + 1.2, -w - 1.6, w + 1.2, "conc", step=3.6)
    H = 12.5
    for x in (-w, w):
        for y in (-w, w):
            b.beam((x * 1.05, y * 1.05, 0), (x * 0.86, y * 0.86, H), 0.28, 0.28, "RailTeal")
    prev = None
    for k in range(1, 5):
        z = H * k / 4
        s = w * (1.05 - 0.19 * k / 4)
        for a, c in (((-s, -s), (s, -s)), ((s, -s), (s, s)), ((s, s), (-s, s)), ((-s, s), (-s, -s))):
            b.beam((*a, z), (*c, z), 0.14, 0.18, "RailTeal")
            z0 = z - H / 4
            b.beam((*a, z0), (*c, z), 0.07, 0.07, "RailWhite")
            b.beam((*c, z0), (*a, z), 0.07, 0.07, "RailWhite")
        side = 1 if k % 2 else -1  # zigzag stair
        for q in range(9):
            t = (q + 0.5) / 9
            b.box(side * (1.7 - 3.4 * t) - 0.2, side * (1.7 - 3.4 * t) + 0.2, -0.2 + side * 0.6 - 0.45, -0.2 + side * 0.6 + 0.45, z0 + H / 4 * t, z0 + H / 4 * t + 0.05, "Metal")
        prev = z
    b.box(-3.4, 3.4, -3.4, 3.4, prev, prev + 0.2, "Concrete")
    c = (-2.6, 2.6, -2.6, 2.6)
    b.box(*c, prev + 0.2, prev + 1.0, "WallWhite", skip=("t", "b"))
    b.box(-2.55, 2.55, -2.55, 2.55, prev + 1.0, prev + 2.6, "Glass", skip=("t", "b"))
    for s in (-2.55, 0, 2.55):
        for t in (-2.58, 2.58):
            b.box(s - 0.06, s + 0.06, t - 0.05, t + 0.05, prev + 1.0, prev + 2.6, "Trim")
            b.box(t - 0.05, t + 0.05, s - 0.06, s + 0.06, prev + 1.0, prev + 2.6, "Trim")
    for a, e in (((-3.3, -3.3), (3.3, -3.3)), ((3.3, -3.3), (3.3, 3.3)), ((3.3, 3.3), (-3.3, 3.3)), ((-3.3, 3.3), (-3.3, -3.3))):
        b.rail(a, e, "RailWhite", base=prev + 0.2, step=0.6)
    top = b.hip(-2.6, 2.6, -2.6, 2.6, prev + 2.6, 0.75, over=1.0)
    b.cyl((0, 0, top), (0, 0, top + 1.6), 0.04, 0.03, 5, "Gold")
    b.front = (0, -w - 1.6)
    return b


def billboard():
    """Welcome arch at the end of a walkway."""
    b = MB()
    b.platform(-4.6, 4.6, -1.6, 1.6)
    for x in (-3.8, 3.8):
        b.box(x - 0.2, x + 0.2, 0.3, 0.7, 0, 5.2, "WallWhite")
    b.box(-4.3, 4.3, 0.3, 0.55, 2.7, 5.0, "RoofTeal")
    b.box(-4.45, 4.45, 0.26, 0.6, 5.0, 5.15, "Gold")
    b.box(-4.45, 4.45, 0.26, 0.6, 2.55, 2.7, "Gold")
    b.text("SELAMAT DATANG", 0.78, "RailWhite", (0, 0.27, 4.1))
    b.text("KE KAMPONG AYER", 0.62, "Yellow", (0, 0.27, 3.2))
    b.gable(-4.4, 4.4, -0.2, 1.1, 5.15, 0.6, "x", "RoofTin", over=0.35, wall="Trim")
    for x in (-3.0, -2.2, 2.2, 3.0):
        b.pot(x, 0.9, s=1.3)
    b.rail((-4.5, 1.5), (4.5, 1.5), "RailWhite")
    b.front = (0, -1.6)
    return b


def pondok():
    """A shaded resting hut beside the walkway."""
    b = MB()
    b.platform(-2.0, 2.0, -2.0, 2.0, step=3.4, brace=False)
    for x in (-1.8, 1.8):
        posts(b, (x,), -1.8, 2.4, "Beam")
        posts(b, (x,), 1.8, 2.4, "Beam")
    b.hip(-1.8, 1.8, -1.8, 1.8, 2.4, 0.62, over=0.6, trim="Beam")
    b.box(-1.7, 1.7, 1.25, 1.7, 0.4, 0.47, "Deck")
    for x in (-1.7, 1.25):
        b.box(x, x + 0.45, -0.9, 1.25, 0.4, 0.47, "Deck")
    for x, y in ((-1.5, 1.45), (1.5, 1.45), (-1.5, -0.7), (1.5, -0.7)):
        b.box(x - 0.06, x + 0.06, y - 0.06, y + 0.06, 0, 0.4, "Beam")
    b.rail((-1.8, 1.8), (1.8, 1.8), "RailGreen")
    for x in (-1.8, 1.8):
        b.rail((x, -1.8), (x, 1.8), "RailGreen")
    b.front = (0, -2.0)
    return b


def tambing():
    """The landing: broad timber steps into the river under a white steel canopy."""
    b = MB()
    F, W = 6.88, 1.75  # half length (the steps end at -F), half the platform width
    top_y, foot_y = -1.3, -F
    slope = 2.4 / 2.79  # crosses the waterline STAIR_FOOT (4.09 m) out from the centre
    z_at = lambda y: -0.1 - (top_y - y) * slope  # noqa: E731
    b.box(-W, W, top_y, F, -0.1, 0, "Deck", bottom="Beam")
    for x in (-W + 0.1, W - 0.1):
        b.box(x - 0.09, x + 0.09, top_y, F, -0.42, -0.1, "Concrete")
        for y in (top_y + 0.2, 2.8, F - 0.3):
            b.pile(x, y, "conc")
    # Steps, stringers and handrails.
    sw = 1.1
    n = 17
    for k in range(n):
        y = top_y - 0.16 - (F + top_y - 0.35) * k / (n - 1)
        b.box(-sw, sw, y - 0.17, y + 0.15, z_at(y) - 0.05, z_at(y) + 0.03, "Deck")
    for s in (-1, 1):
        x = s * (sw + 0.05)
        b.beam((x, top_y, z_at(top_y) - 0.12), (x, foot_y, z_at(foot_y) - 0.12), 0.1, 0.34, "Pile")
        b.beam((x, top_y, 0.95), (x, -4.2, z_at(-4.2) + 1.0), 0.06, 0.06, "RailWhite")
        for y in (top_y - 0.05, -2.7, -4.2):
            b.box(x - 0.035, x + 0.035, y - 0.035, y + 0.035, z_at(y) - 0.1, z_at(y) + 1.0, "RailWhite")
        b.pile(s * (sw + 0.05), -3.5, "timber", top=z_at(-3.5) - 0.2, col=False)
    # Canopy.
    h = 2.75
    for x in (-W + 0.12, W - 0.12):
        posts(b, (x,), top_y + 0.35, h, "RailWhite")
        posts(b, (x,), 1.7, h, "RailWhite")
        posts(b, (x,), 4.6, h, "RailWhite")
    b.gable(-W, W, top_y + 0.1, 4.9, h, 0.42, "y", "RoofTeal", over=0.55, trim="RailWhite")
    for y in (top_y + 0.35, 1.7, 4.6):
        b.beam((-W, y, h - 0.02), (W, y, h - 0.02), 0.07, 0.1, "RailWhite")
    b.box(-1.1, 1.1, top_y - 0.42, top_y - 0.36, h - 0.18, h + 0.32, "TrimBlue")
    b.text("TAMBING", 0.42, "RailWhite", (0, top_y - 0.44, h + 0.07))
    b.text("TAMBING", 0.42, "RailWhite", (0, top_y - 0.34, h + 0.07), (-1, 0, 0))
    for s in (-1, 1):
        x = s * (W - 0.1)
        b.rail((x, top_y + 0.35), (x, F - 0.1), "RailWhite", step=0.5)
        b.box(s * (W - 0.55), s * (W - 0.2), 0.2, 3.8, 0.4, 0.46, "Deck")  # benches
        for y in (0.5, 2.0, 3.5):
            b.box(s * (W - 0.5), s * (W - 0.25), y - 0.05, y + 0.05, 0, 0.4, "Concrete")
    # Life ring on a post, lamp under the ridge, tyres as fenders.
    b.cyl((-W + 0.03, 1.7, 1.45), (-W - 0.06, 1.7, 1.45), 0.34, 0.34, 12, "Red")
    b.cyl((-W + 0.05, 1.7, 1.45), (-W - 0.08, 1.7, 1.45), 0.18, 0.18, 12, "RailWhite")
    b.box(-0.4, 0.4, 1.5, 1.9, h + 0.28, h + 0.34, "Lamp")
    for s in (-1, 1):
        for y in (0.4, 2.6):
            b.cyl((s * (W + 0.02), y, -0.55), (s * (W + 0.2), y, -0.55), 0.32, 0.32, 10, "Dark")
    b.front = (0, F)
    b.stair = ((0, foot_y, z_at(foot_y)), (0, top_y, -0.1), 2 * sw)
    return b


# --- walkways ---------------------------------------------------------------

def planked(b, prof, half=HALF_W, w=0.255, mat="Deck"):
    """Cross planks along a height profile [(y, z)...]."""
    for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
        L = ((y1 - y0) ** 2 + (z1 - z0) ** 2) ** 0.5
        n = max(1, round(L / w))
        for k in range(n):
            t0, t1 = k / n, (k + 0.93) / n
            e = 0.03 * ((k * 5) % 3 - 1)
            a, c = (y0 + (y1 - y0) * t0, z0 + (z1 - z0) * t0), (y0 + (y1 - y0) * t1, z0 + (z1 - z0) * t1)
            b.hexa([(-half + e, a[0], a[1] - 0.05), (half + e, a[0], a[1] - 0.05), (half + e, c[0], c[1] - 0.05), (-half + e, c[0], c[1] - 0.05),
                    (-half + e, a[0], a[1]), (half + e, a[0], a[1]), (half + e, c[0], c[1]), (-half + e, c[0], c[1])], mat)


def pipes(b, prof, x=-HALF_W - 0.12, drop=0.24):
    """The village mains slung along the walkway edge: a blue supply pipe over a grey one."""
    for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
        b.cyl((x, y0, z0 - drop), (x, y1, z1 - drop), 0.075, 0.075, 6, "PipeBlue", caps=False)
        b.cyl((x + 0.02, y0, z0 - drop - 0.2), (x + 0.02, y1, z1 - drop - 0.2), 0.05, 0.05, 6, "PipeGrey", caps=False)


def bridge():
    """One flat walkway piece: planks on stringers, a pair of piles each end, mains alongside."""
    b = MB()
    h = SPAN / 2
    prof = [(-h, 0), (h, 0)]
    planked(b, prof)
    for x in (-1.0, 0, 1.0):
        b.box(x - 0.06, x + 0.06, -h, h, -0.26, -0.05, "Beam")
    for y in (-1.27, 1.27):
        b.box(-HALF_W - 0.22, HALF_W + 0.05, y - 0.08, y + 0.08, -0.46, -0.26, "Beam")
        for x in (-1.12, 1.12):
            b.pile(x, y, top=-0.4, r=0.12)
    b.beam((-1.12, -1.2, WATER + 0.55), (1.12, -1.2, -0.5), 0.06, 0.12, "Pile")
    pipes(b, prof)
    return b


def gangway():
    """The short plank ramp from a walkway to a house's verandah."""
    b = MB()
    h = 0.85
    planked(b, [(-h, 0), (h, 0)])
    for x in (-0.9, 0.9):
        b.box(x - 0.05, x + 0.05, -h, h, -0.22, -0.05, "Beam")
    b.pile(0, 0, top=-0.2, col=False, r=0.1)
    b.cyl((0.6, -h, -0.3), (0.6, h, -0.3), 0.035, 0.035, 5, "PipeBlue", caps=False)  # the house's own supply
    return b


def slope_rail(b, prof, x, mat, h=1.0, step=1.45):
    """Handrail, mid rails and posts following a height profile."""
    for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
        for k, t in ((h, 0.075), (h * 0.62, 0.05), (h * 0.3, 0.05)):
            b.beam((x, y0, z0 + k), (x, y1, z1 + k), t, t, mat)
        n = max(1, round(abs(y1 - y0) / step))
        for i in range(n + 1):
            y, z = y0 + (y1 - y0) * i / n, z0 + (z1 - z0) * i / n
            b.box(x - 0.045, x + 0.045, y - 0.045, y + 0.045, z - 0.25, z + h + 0.04, mat)


# The two raised bridges' centreline heights, metres above the deck. The game reads the
# same numbers from RAISED in shared/villageManifest.ts to lift walkers over them.
ARCH_PROF = [(-6.0, 0), (-1.7, 2.0), (1.7, 2.0), (6.0, 0)]
FLYOVER_PROF = [(-19.0, 0), (-8.5, 3.5), (-4.0, 3.9), (4.0, 3.9), (8.5, 3.5), (19.0, 0)]


def arch_bridge():
    """Timber footbridge humped over a boat lane, as in the older villages."""
    b = MB()
    planked(b, ARCH_PROF)
    for x in (-1.05, 1.05):
        for (y0, z0), (y1, z1) in zip(ARCH_PROF, ARCH_PROF[1:]):
            b.beam((x, y0, z0 - 0.18), (x, y1, z1 - 0.18), 0.12, 0.26, "Beam")
    for y in (-4.45, 4.45):
        z = 2.0 * (6.0 - 4.45) / 4.3
        for x in (-1.12, 1.12):
            b.pile(x, y, top=z - 0.25, r=0.15)
        b.box(-1.35, 1.35, y - 0.09, y + 0.09, z - 0.5, z - 0.28, "Beam")
        b.beam((-1.12, y, WATER + 0.5), (1.12, y, z - 0.5), 0.07, 0.13, "Pile")
        s = 1 if y > 0 else -1  # knee braces up to the raised span
        for x in (-1.05, 1.05):
            b.beam((x, y, -0.3), (x, s * 2.2, 1.55), 0.12, 0.14, "Beam")
    for x in (-HALF_W + 0.06, HALF_W - 0.06):
        slope_rail(b, ARCH_PROF, x, "RailWhite")
    pipes(b, ARCH_PROF)
    return b


def flyover_bridge():
    """The big one: a concrete footbridge high over the main channel, steel rails and lamps."""
    b = MB()
    P = FLYOVER_PROF
    w = HALF_W
    for (y0, z0), (y1, z1) in zip(P, P[1:]):
        b.hexa([(-w, y0, z0 - 0.22), (w, y0, z0 - 0.22), (w, y1, z1 - 0.22), (-w, y1, z1 - 0.22), (-w, y0, z0), (w, y0, z0), (w, y1, z1), (-w, y1, z1)], "Concrete")
        for x in (-0.8, 0.8):  # girders
            b.beam((x, y0, z0 - 0.5), (x, y1, z1 - 0.5), 0.26, 0.6, "Concrete")
        for s in (-1, 1):  # painted kerb
            b.beam((s * (w + 0.03), y0, z0 - 0.08), (s * (w + 0.03), y1, z1 - 0.08), 0.1, 0.34, "RailTeal")
    z_at = lambda y: next(z0 + (z1 - z0) * (y - y0) / (y1 - y0) for (y0, z0), (y1, z1) in zip(P, P[1:]) if y0 <= y <= y1)  # noqa: E731
    for y in (9.3, 13.0, 16.6):
        for s in (-1, 1):
            z = z_at(s * y)
            for x in (-0.95, 0.95):
                b.box(x - 0.2, x + 0.2, s * y - 0.2, s * y + 0.2, BED, z - 0.75, "Concrete")
                b.cols.append((x, s * y, 0.2))
            b.box(-1.3, 1.3, s * y - 0.24, s * y + 0.24, z - 1.0, z - 0.68, "Concrete")
    for x in (-w + 0.05, w - 0.05):
        slope_rail(b, P, x, "RailTeal", h=1.1, step=1.6)
        for (y0, z0), (y1, z1) in zip(P, P[1:]):  # mesh of slim bars
            n = round(abs(y1 - y0) / 0.4)
            for i in range(1, n):
                y, z = y0 + (y1 - y0) * i / n, z0 + (z1 - z0) * i / n
                b.box(x - 0.015, x + 0.015, y - 0.015, y + 0.015, z, z + 1.1, "RailTeal", skip=("t", "b"))
    for y in (-8.5, 8.5):
        for x in (-w - 0.05, w + 0.05):
            z = z_at(y)
            b.cyl((x, y, z - 0.3), (x, y, z + 3.4), 0.05, 0.04, 6, "RailWhite", caps=False)
            b.beam((x, y, z + 3.4), (x * 0.45, y, z + 3.55), 0.05, 0.05, "RailWhite")
            b.box(x * 0.45 - 0.18, x * 0.45 + 0.18, y - 0.1, y + 0.1, z + 3.46, z + 3.54, "Lamp")
    pipes(b, P, x=-HALF_W - 0.16, drop=0.42)
    b.box(-1.4, 1.4, -0.04, 0.04, 2.75, 3.25, "RailWhite")  # clearance board under the span
    b.text("HAD TINGGI 5.0 M", 0.24, "Red", (0, -0.06, 3.0))
    b.text("HAD TINGGI 5.0 M", 0.24, "Red", (0, 0.06, 3.0), (-1, 0, 0))
    return b


def walk_rail():
    """Half a walkway piece of railing, along +y, standing on the deck edge at x = 0."""
    b = MB()
    q = SPAN / 4
    slope_rail(b, [(-q, 0), (q, 0)], 0, "RailGreen", step=1.275)
    return b


def pole():
    """Timber power pole: crossarm, insulators, street lamp and a meter box."""
    b = MB()
    b.cyl((0, 0, BED), (0, 0, 7.0), 0.15, 0.1, 7, "Pile", caps=True)
    b.beam((-0.75, 0, 6.55), (0.75, 0, 6.55), 0.1, 0.1, "Beam")
    for x in (-0.6, 0, 0.6):
        b.cyl((x, 0, 6.6), (x, 0, 6.78), 0.045, 0.03, 6, "RailWhite")
    b.beam((-0.05, 0, 6.0), (-0.5, 0, 6.5), 0.04, 0.04, "Metal")
    b.beam((0.05, 0, 6.0), (0.5, 0, 6.5), 0.04, 0.04, "Metal")
    b.beam((0, 0, 4.6), (1.25, 0, 5.0), 0.05, 0.05, "Metal")  # the lamp hangs over the deck (+x)
    b.box(0.95, 1.5, -0.11, 0.11, 4.93, 5.02, "Metal")
    b.box(1.0, 1.45, -0.08, 0.08, 4.89, 4.93, "Lamp")
    b.box(0.1, 0.32, -0.16, 0.16, 1.4, 1.95, "Metal")
    b.cyl((0.16, 0.0, -0.4), (0.16, 0.0, 1.4), 0.025, 0.025, 5, "Dark", caps=False)
    return b


def wires(lines, sag):
    """Unit-length (0..1 along +y) hanging cables; the layout stretches y to the span."""
    b = MB()
    n = 8
    for x, z, r in lines:
        p = [(x, k / n, z - 4 * sag * (k / n) * (1 - k / n)) for k in range(n + 1)]
        i = len(b.v)
        for q in p:
            b.v += [(q[0] - r, q[1], q[2] - r * 0.6), (q[0] + r, q[1], q[2] - r * 0.6), (q[0], q[1], q[2] + r)]
        for k in range(n):
            for j in range(3):
                a, c = i + k * 3 + j, i + k * 3 + (j + 1) % 3
                b.f.append((a, a + 3, c + 3, c))
                b.m.append("Dark")
    return b


def power_line():
    return wires([(-0.6, 0.22, 0.02), (0, 0.22, 0.02), (0.6, 0.22, 0.02), (0.0, -0.75, 0.035)], 0.55)


def drop_wire():
    return wires([(0, 0, 0.018)], 0.4)


# name -> (builder, .blend, object, collection, directory, extra finish args)
KIT = {
    **{f"house_{c}": (globals()[f"house_{c}"], f"House {c.upper()}.blend", f"House {c.upper()}", f"Atom_House{c.upper()}", ATOMS, {}) for c in "abcdefgh"},
    "school": (school, "School.blend", "School", "Atom_School", ATOMS, {}),
    "masjid": (masjid, "Masjid.blend", "Masjid", "Atom_Masjid", ATOMS, {}),
    "restaurant": (restaurant, "Restaurant.blend", "restaurant", "Atom_Restaurant", ATOMS, {}),
    "kedai": (kedai, "Kedai.blend", "Kedai", "Atom_Kedai", ATOMS, {}),
    "bomba": (bomba, "Bomba.blend", "Bomba", "Atom_Bomba", ATOMS, {}),
    "tower": (tower, "Tower.blend", "Tower", "Atom_Tower", ATOMS, {}),
    "billboard": (billboard, "Billboard.blend", "Cube", "Atom_Billboard", ATOMS, {}),
    "pondok": (pondok, "Pondok.blend", "Pondok", "Atom_Pondok", ATOMS, {}),
    "tambing": (tambing, "Tambing.blend", "Tambing", "Atom_Tambing", ATOMS, {}),
    "gangway": (gangway, "Gangway.blend", "Gangway", "Atom_Gangway", ATOMS, {}),
    "pole": (pole, "Pole.blend", "Pole", "Atom_Pole", ATOMS, {}),
    "walk_rail": (walk_rail, "Walk Rail.blend", "Walk Rail", "Atom_WalkRail", ATOMS, {"centre": False, "deck": False}),
    "power_line": (power_line, "Power Line.blend", "Power Line", "Atom_PowerLine", ATOMS, {"centre": False, "deck": False}),
    "drop_wire": (drop_wire, "Drop Wire.blend", "Drop Wire", "Atom_DropWire", ATOMS, {"centre": False, "deck": False}),
    "bridge": (bridge, "bridge.blend", "Bridge", "Molecule_Bridge", MOLS, {}),
    "arch_bridge": (arch_bridge, "arch_bridge.blend", "Arch Bridge", "Molecule_ArchBridge", MOLS, {}),
    "flyover_bridge": (flyover_bridge, "flyover_bridge.blend", "Flyover Bridge", "Molecule_FlyoverBridge", MOLS, {}),
}


def main():
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in only or KIT:
        fn, blend, obj, coll, out, kw = KIT[name]
        fn().finish(blend, obj, coll, out, **kw)


if __name__ == "__main__":
    main()
