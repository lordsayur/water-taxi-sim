"""Shared authoring conventions for the Blender export tools.

Import this from tools/*.py run under Blender (sys.path includes the script
directory, so ``from conventions import ...`` works when the tool is invoked as
``blender --python tools/foo.py``).
"""

# The water reference plane: an authoring aid only, never exported or measured.
REF_OBJECT = "WATER_PLANE"
REF_COLLECTION = "ref"

# Empties that carry authored semantics (custom props -> glTF extras), read by
# measure_models.py.
ANCHOR_NAMES = ("STAIR", "STAIR_HI", "DOCK", "RECEIVER", "MOLECULE")


def is_collision(name: str) -> bool:
    """An author's collision mesh: the `_Col` / ` Col` suffix convention. One
    definition so the exporter (what ships) and the measurer (what becomes a
    collider) cannot drift."""
    return "_col" in name.lower().replace(" ", "_")


def is_ref_name(name: str) -> bool:
    """The WATER_PLANE, an explicit REFP marker, or a duplicate-suffixed variant
    (WATER_PLANE.001)."""
    return name in (REF_OBJECT, "REFP") or name.startswith(REF_OBJECT)
