import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCH_HALF,
  ARCH_RISE,
  RAISED,
  DOOR_REACH,
  VILLAGE_MANIFEST,
  WALK_PAD,
  archLift,
  footprint,
  inFootprint,
  villageCollision,
  villageDocks,
  villageLayouts,
  villageRegions,
} from '../shared/villageManifest';
import { MANIFEST } from '../shared/prefabs';
import { ISLANDS, RIPAS, RIPAS_PIERS, containBoat, onRiver } from '../shared/islands';
import { createBoat } from '../shared/boat';
import { berthPoint } from '../shared/docks';
import { villageWalk } from '../shared/game';
import { readFileSync } from 'node:fs';

// The world is baked, not generated: assets/blender/organisms/village_<i>.blend is the
// source, exported to client/village.manifest.json. These tests validate the
// committed manifest instead of generator invariants, so a bad export or a
// hand-edit that drifts from the models fails CI.

test('the manifest is versioned', () => {
  assert.equal(VILLAGE_MANIFEST.version, 1);
});

test('every instance names a model that models.manifest.json measures', () => {
  // The server and client can only place a model they can measure; a molecule or
  // atom missing from the model manifest would place nothing and collide nothing.
  for (const inst of VILLAGE_MANIFEST.instances) {
    assert.ok(MANIFEST[inst.model], `instance model "${inst.model}" is not in models.manifest.json`);
  }
});

test('the world has docks, and every dock is a Tambing', () => {
  assert.ok(VILLAGE_MANIFEST.docks.length >= 3, 'at least the three original docks');
  for (const d of VILLAGE_MANIFEST.docks) {
    assert.ok(d.name.length > 0);
    assert.deepEqual(d.berth.length, 2);
  }
});

test('the dock API and the manifest agree', () => {
  const docks = villageDocks();
  assert.equal(docks.length, VILLAGE_MANIFEST.docks.length);
  docks.forEach((d, i) => {
    const src = VILLAGE_MANIFEST.docks[i];
    assert.equal(d.pos[0], src.x);
    assert.equal(d.pos[2], src.z);
  });
});

test('regions group docks and buildings by their authored village', () => {
  const regions = villageRegions();
  assert.equal(regions.length, Math.max(...VILLAGE_MANIFEST.docks.map((d) => d.village)) + 1);
  const totalDocks = regions.reduce((n, r) => n + r.docks.length, 0);
  assert.equal(totalDocks, VILLAGE_MANIFEST.docks.length);
  const totalBuildings = regions.reduce((n, r) => n + r.buildings.length, 0);
  assert.equal(totalBuildings, VILLAGE_MANIFEST.buildings.length);
  for (const r of regions) for (const b of r.buildings) assert.ok(b.path.length >= 2, `${b.name} has a walk path`);
});

test('the layout gives every dock a wait spot and a set of buildings', () => {
  const layouts = villageLayouts();
  assert.equal(layouts.length, VILLAGE_MANIFEST.docks.length);
  for (const l of layouts) {
    assert.ok(Number.isFinite(l.wait[0]) && Number.isFinite(l.wait[1]));
    assert.ok(l.buildings.length > 0, 'each dock has reachable buildings');
  }
});

const WALKWAY_FEET = VILLAGE_MANIFEST.instances
  .filter((i) => /bridge|gangway|tambing/.test(i.model))
  .map((i) => footprint(i.model, i.x, i.z, i.yaw));
const BUILDING_FEET = VILLAGE_MANIFEST.buildings.map((b) => footprint(b.name, b.x, b.z, b.yaw));

test('derived walks stay on the walkways, never over open water', () => {
  // Independent of the walk grid: sample every walk every 0.25 m and require a
  // real bridge or Tambing deck under it (within the grid's padding plus half a
  // cell). Only the step from a building's door onto the deck may cross a gap.
  const slack = WALK_PAD + 0.25;
  villageLayouts().forEach((layout, d) => {
    layout.buildings.forEach((_, k) => {
      const walk = villageWalk(layout, k, true);
      const door = walk[1];
      for (let s = 1; s < walk.length - 1; s++) {
        const [a, b] = [walk[s], walk[s + 1]];
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
        for (let t = 0; t <= n; t++) {
          const x = a[0] + ((b[0] - a[0]) * t) / n;
          const z = a[1] + ((b[1] - a[1]) * t) / n;
          if (Math.hypot(x - door[0], z - door[1]) <= DOOR_REACH) continue;
          const onDeck = WALKWAY_FEET.some((f) => Math.abs(f.x - x) < 22 && Math.abs(f.z - z) < 22 && inFootprint(f, x, z, slack));
          assert.ok(onDeck, `dock ${d} building ${k}: walk leaves the walkways at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }
      }
    });
  });
});

test('every building is reached from a Tambing, and each Tambing reaches all of its village', () => {
  const layouts = villageLayouts();
  const reached = new Set(layouts.flatMap((l) => l.buildings.map((b) => `${b.centre[0]},${b.centre[1]}`)));
  for (const b of VILLAGE_MANIFEST.buildings) {
    assert.ok(reached.has(`${b.x},${b.z}`), `${b.name} at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) in village ${b.village} reaches no Tambing`);
  }
  VILLAGE_MANIFEST.docks.forEach((d, i) => {
    const total = VILLAGE_MANIFEST.buildings.filter((b) => b.village === d.village).length;
    assert.equal(layouts[i].buildings.length, total, `${d.name} reaches every building in its village`);
  });
});

test('no building stands on a berth', () => {
  // A house over the stair foot leaves the boat no room to tie up.
  for (const dock of villageDocks()) {
    const [x, , z] = berthPoint(dock);
    for (const [i, f] of BUILDING_FEET.entries()) {
      const b = VILLAGE_MANIFEST.buildings[i];
      assert.ok(!inFootprint(f, x, z, 2), `${b.name} at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) covers the ${dock.name} berth`);
    }
  }
});

test('no two houses in a village overlap', () => {
  // Sample each box's grid against the other so a redesign cannot stack houses.
  const hit = (a: (typeof BUILDING_FEET)[number], b: (typeof BUILDING_FEET)[number]) => {
    for (const [f, g] of [[a, b], [b, a]]) {
      for (let i = -f.hx; i <= f.hx; i += 1) for (let j = -f.hz; j <= f.hz; j += 1) {
        if (inFootprint(g, f.x + i * f.cos + j * f.sin, f.z - i * f.sin + j * f.cos, 0.5)) return true;
      }
    }
    return false;
  };
  const bs = VILLAGE_MANIFEST.buildings;
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    if (bs[i].village === bs[j].village) assert.ok(!hit(BUILDING_FEET[i], BUILDING_FEET[j]), `${bs[i].name} and ${bs[j].name} overlap in village ${bs[i].village}`);
  }
});

test('collision covers every instance and every dock has a stair wall', () => {
  const { colliders, walls, stairs } = villageCollision();
  assert.ok(colliders.length > 0, 'the world has pillar colliders');
  assert.equal(walls.length, VILLAGE_MANIFEST.docks.length, 'one Tambing stair wall per dock');
  assert.equal(stairs.length, VILLAGE_MANIFEST.docks.length, 'one stair per dock, in dock order');
  for (const s of stairs) assert.ok(s, 'every dock has a measurable stair');
});

test('islands clear every building, dock and bridge; all of it stands in the river, and the bank holds a boat', () => {
  const pts = [...VILLAGE_MANIFEST.instances.map((i) => [i.x, i.z]), ...VILLAGE_MANIFEST.docks.map((d) => [d.x, d.z]), [0, 0]];
  for (const isl of ISLANDS) for (const [x, z] of pts) assert.ok(Math.hypot(x - isl.x, z - isl.z) > isl.r + 12, `island ${isl.x},${isl.z} crowds ${x},${z}`);
  for (const i of VILLAGE_MANIFEST.instances) assert.ok(onRiver(i.x, i.z, 1), `${i.model} at (${i.x}, ${i.z}) is on land`);
  // Out of the Kampong's strands straight at the bank: she is held on the water.
  const boat = createBoat([240, 0, -180], 0);
  boat.vel = [0, 0, 10];
  boat.pos[2] = -160;
  assert.ok(containBoat(boat));
  assert.ok(onRiver(boat.pos[0], boat.pos[2]) && boat.vel[2] < 1, `${boat.pos}`);
});

test('village.glb draws a Tambing at every manifest dock (no visual/collision drift)', () => {
  // CI has no Blender, so read the glTF JSON chunk directly: header 12 bytes, then
  // chunk length + type, then the JSON. Tambing nodes sit ~2.5 m off the dock centre.
  const glb = readFileSync(new URL('../client/assets/world/village.glb', import.meta.url));
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  // The exporter also leaves unreferenced nodes behind, so walk only what the scene reaches.
  type GNode = { name?: string; translation?: number[]; children?: number[] };
  const tambings: [number, number][] = [];
  const stack: number[] = [...json.scenes[json.scene ?? 0].nodes];
  while (stack.length) {
    const n: GNode = json.nodes[stack.pop() as number];
    stack.push(...(n.children ?? []));
    if (n.name?.startsWith('Tambing') && n.translation) tambings.push([n.translation[0], n.translation[2]]);
  }
  assert.equal(tambings.length, VILLAGE_MANIFEST.docks.length, 'one drawn Tambing per dock');
  for (const d of VILLAGE_MANIFEST.docks) {
    assert.ok(tambings.some(([x, z]) => Math.hypot(x - d.x, z - d.z) < 5), `${d.name} has no drawn Tambing within 5 m`);
  }
});

// --- Lanes and arches --------------------------------------------------------
// Each village is straight trunk walkways with houses fronting them, cut by 8 m water
// lanes and 17 m channels; a raised bridge carries the walkway over every one (tools/design_villages.ts).

const ARCHES = VILLAGE_MANIFEST.instances.filter((i) => RAISED[i.model]);
/** A raised bridge's half length along the walkway. */
const halfOf = (model: string) => RAISED[model][RAISED[model].length - 1][0];
const LANDS = VILLAGE_MANIFEST.instances.filter((i) => i.model === 'bridge' || i.model === 'tambing').map((i) => footprint(i.model, i.x, i.z, i.yaw));

test('a village lies as its strand of the river does, and everything in it is square to that: no diagonals', () => {
  // Every piece stands within reach of a Tambing of its own village, which has its turn.
  const by = [...VILLAGE_MANIFEST.buildings.map((b) => ({ ...b, model: b.name })), ...ARCHES];
  for (const i of by) {
    const near = 'village' in i ? VILLAGE_MANIFEST.docks.filter((d) => d.village === i.village) : VILLAGE_MANIFEST.docks;
    assert.ok(near.some((d) => { const off = ((((i.yaw - d.yaw) % 90) + 90) % 90); return off < 0.5 || off > 89.5; }), `${i.model} at (${i.x}, ${i.z}) is turned ${i.yaw} degrees`);
  }
});

test('the villages have lanes: arches exist and each spans water between two houses-free banks', () => {
  assert.ok(ARCHES.length >= 8, `${ARCHES.length} raised bridges`);
  for (const model of Object.keys(RAISED)) assert.ok(ARCHES.some((a) => a.model === model), `no ${model} in the world`);
  for (const a of ARCHES) {
    const f = footprint(a.model, a.x, a.z, a.yaw);
    for (const [i, h] of BUILDING_FEET.entries()) {
      assert.ok(!inFootprint(h, f.x, f.z, 3) && !inFootprint(f, h.x, h.z, 3), `arch at (${a.x}, ${a.z}) touches ${VILLAGE_MANIFEST.buildings[i].name}`);
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) assert.ok(!inFootprint(h, f.x + dx * f.hx * f.cos + dz * f.hz * f.sin, f.z - dx * f.hx * f.sin + dz * f.hz * f.cos, 1), `arch corner inside ${VILLAGE_MANIFEST.buildings[i].name}`);
    }
    // Both ends land on flat deck: a point just past each end is on a bridge or Tambing.
    for (const sign of [-1, 1]) {
      const d = halfOf(a.model) + 0.8;
      const [x, z] = [a.x + sign * d * f.sin, a.z + sign * d * f.cos];
      assert.ok(LANDS.some((l) => inFootprint(l, x, z)), `arch at (${a.x}, ${a.z}) ends over open water on one side`);
    }
    // ... and the middle is water: nothing walkable under the apex but the arch itself.
    assert.ok(!LANDS.some((l) => inFootprint(l, a.x, a.z)), `a flat piece sits under the arch at (${a.x}, ${a.z})`);
  }
});

test('every lane is navigable: a 1.6 m corridor runs under each arch and between the houses', () => {
  const { colliders: all } = villageCollision();
  for (const a of ARCHES) {
    const f = footprint(a.model, a.x, a.z, a.yaw);
    // The lane crosses the arch's long axis at right angles; sweep it both ways.
    const across: [number, number] = [f.cos, -f.sin];
    const colliders = all.filter((c) => Math.hypot(c.x - a.x, c.z - a.z) < 60);
    for (let t = -30; t <= 30; t += 0.5) {
      const x = a.x + across[0] * t;
      const z = a.z + across[1] * t;
      for (const c of colliders) if (Math.hypot(c.x - x, c.z - z) <= c.r + 0.8) assert.fail(`lane under the arch at (${a.x}, ${a.z}) is blocked at ${t} m by a pillar at (${c.x.toFixed(1)}, ${c.z.toFixed(1)})`);
      for (const [i, h] of BUILDING_FEET.entries()) if (inFootprint(h, x, z, 0.8)) assert.fail(`lane under the arch at (${a.x}, ${a.z}) runs into ${VILLAGE_MANIFEST.buildings[i].name}`);
    }
  }
});

test('archLift: walkers climb the ramp, cross the flat top, and are level everywhere else', () => {
  const f = [{ ...footprint('arch_bridge', 10, 20, 0), prof: RAISED.arch_bridge }];
  const close = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 1e-3, `${msg}: ${a} vs ${b}`);
  close(archLift(10, 20, f), ARCH_RISE, 'middle');
  close(archLift(10, 21.5, f), ARCH_RISE, 'still on the flat top');
  close(archLift(10, 20 + ARCH_HALF - 1e-6, f), 0, 'foot');
  close(archLift(10, 20 + (1.7 + ARCH_HALF) / 2, f), ARCH_RISE / 2, 'halfway up the ramp');
  assert.equal(archLift(10, 20 + ARCH_HALF + 1, f), 0);
  assert.equal(archLift(40, 20, f), 0);
});

test('the raised profiles span the models they belong to', () => {
  for (const model of Object.keys(RAISED)) {
    const { hz } = footprint(model, 0, 0, 0);
    assert.ok(Math.abs(hz - halfOf(model)) < 0.2, `${model}: ${hz.toFixed(2)} m drawn, ${halfOf(model)} m walked`);
  }
});

test('moored boats leave the berths, the walkways and the houses alone', () => {
  const { moored } = VILLAGE_MANIFEST;
  assert.ok(moored.length > 60, `${moored.length} moored boats`);
  for (const b of moored) {
    const yaw = (b.yaw * Math.PI) / 180;
    for (const d of villageDocks()) {
      const p = berthPoint(d);
      assert.ok(Math.hypot(p[0] - b.x, p[2] - b.z) > 12, `boat at (${b.x}, ${b.z}) crowds ${d.name}`);
    }
    for (const t of [-4, -2, 0, 2, 4]) {
      const [x, z] = [b.x + Math.sin(yaw) * t, b.z + Math.cos(yaw) * t];
      assert.ok(!WALKWAY_FEET.some((f) => inFootprint(f, x, z, 0.7)), `boat at (${b.x}, ${b.z}) is under a walkway`);
      for (const [i, f] of BUILDING_FEET.entries()) assert.ok(!inFootprint(f, x, z, 0), `boat at (${b.x}, ${b.z}) is inside ${VILLAGE_MANIFEST.buildings[i].name}`);
    }
  }
});

test('the RIPAS bridge stands clear of the villages and boats pass between its piers', () => {
  for (const i of VILLAGE_MANIFEST.instances) assert.ok(Math.abs(i.x - RIPAS.x) > 12 || Math.abs(i.z - RIPAS.pylonZ) > RIPAS.half, `${i.model} at (${i.x}, ${i.z}) is under the bridge`);
  for (const i of ISLANDS) assert.ok(Math.abs(i.x - RIPAS.x) > i.r + 12 || Math.abs(i.z - RIPAS.pylonZ) > RIPAS.half, `island at (${i.x}, ${i.z}) is under the bridge`);
  const zs = [...new Set(RIPAS_PIERS.map((p) => p.z))].sort((a, b) => a - b);
  for (let i = 1; i < zs.length; i++) assert.ok(zs[i] - zs[i - 1] > 30, 'a wide channel between every pair of piers');
});
