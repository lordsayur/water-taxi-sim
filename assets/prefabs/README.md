# Custom prefabs (import reference)

Copied from `RavenfieldToolsPack/Assets/Prefabs/Prefab_Custom`. These are Unity
5.6 binary `.prefab` assets, not meshes, and they cannot be imported directly:
they carry no GUIDs and no asset paths, so nothing links a prefab to a specific
`.blend`. They are kept only as the authoritative record of **how each custom
model is composed in-engine**.

## Why they matter

- **Composition.** Several prefabs are assemblies of shared sub-meshes, which
  the `.blend` files do not show on their own.
- **Collision naming.** The `*_Col` / `*_Col_2` object names document which
  collision set belongs to which model.
- **Canonical transform.** Placement, rotation and scale each model was
  authored at.

## Composition

| Prefab | Sub-objects |
|---|---|
| House A | `House_A`, `Pier_1`, `Pillar`, `Pillar_A`, `Pillar_B`, `Ramp` |
| House B/C/D/G | `<House_X>`, `Pier_1`, `Pillar`, `Pillar_A`, `Pillar_B`, `Ramp` |
| House E/F/H | `<House_X>`, `<House_X>_Col` only |
| Pondok | `Pondok`, `Pondok_Col` |
| Restaurant | `restaurant`, `restaurant_Col` |
| School | `School`, `School_Col` |
| Tambing | `Tambing`, `Tambing_Col`, `Tambing_Col_2` |
| Tower | `Tower`, `Tower_Col`, `Stair` |
| Pier_1 | `Pier_1`, `Pillar_A`, `Pillar_B`, `Ramp` |
| Pier_4 | 4x `Pier_1`, `Pillar_A`, `Pillar_B`, `Ramp` |
| Pier_Slope | `Pier_Slope`, `Pillar_A`, `Pillar_B`, `Ramp`, slope mesh |
| Platform | 9x `Pier_1`, `Pillar_A`, `Pillar_B`, `Ramp` |
| Bridge | `Bridge`, 8x `Pier_Slope`, `Pillar_A`, `Pillar_B`, `Ramp` |

## The gap: models that exist only as prefabs

`Bridge`, `Platform`, `Pier_1`, `Pier_4` and `Pier_Slope` have **no standalone
`.blend`** in `Models_Custom`. The only pier source is `Pier.blend`, a kit of
parts:

| Part | Size (m, x/y/z) | Role |
|---|---|---|
| `Pillar A`, `Pillar B` | 3.0 x 9.75 x 0.3 | the two stilt posts |
| `Ramp` | 3.0 x 0.3 x 6.0 | the deck |
| `Rail` | 0.26 x 6.0 x 1.04 | guard rail along one edge |
| `Shield` | 0.08 x 3.04 x 0.52 | end panel |

`tools/export_models.py` exports those parts one-per-file (`pier_pillar_a`,
`pier_pillar_b`, `pier_ramp`, `pier_rail`, `pier_shield`) and the game assembles
them (`pierAssembly()` in `client/main.ts`) to build every dock. The four other
pier layouts above can be assembled the same way from these parts if needed.

## Regenerating the GLBs

`tools/export_models.py` converts every `.blend` to
`client/assets/models/<name>.glb`:

- The sources use a bare Diffuse BSDF, which the glTF exporter drops; the script
  rebuilds each material as a Principled BSDF so the colour survives.
- Textures point at Windows paths (`C:\Users\Omar\...`); the script relinks any
  texture that exists under `assets/models` and otherwise falls back to a
  material-name palette (`PALETTE`).
- Normal/specular maps (`*_N`, `*_S`, ...) are never wired into Base Color.

```bash
blender --background --factory-startup --python tools/export_models.py
blender --background --factory-startup --python tools/preview_pier.py    # optional check
```