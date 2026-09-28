// Split the outboard out of client/assets/boat.glb into its own `Engine` node.
//
// The supplied model has the outboard welded into the single BoatHull mesh, so
// steering could not rotate it. This script finds the outboard as the welded
// vertex component whose lowest point sits below y=0, compacts the hull and the
// outboard into separate accessors, moves the outboard into a mesh whose origin
// is the swivel axis (PIVOT), and rewrites the GLB in place. The WaterMask node
// is copied through untouched.
//
// Usage: node scripts/split-engine.mjs [file.glb]
// The client (client/main.ts) expects a node named `Engine`; re-run this after
// regenerating the asset from boat.rar.

import fs from 'node:fs';

const FILE = process.argv[2] ?? 'client/assets/boat.glb';
const PIVOT = [-123.5, 0, 0];

const buf = fs.readFileSync(FILE);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binOff = 20 + jsonLen + 8;
const { accessors: A, bufferViews: BV } = json;

if (json.nodes.some((n) => n.name === 'Engine')) {
  console.log('already split, nothing to do');
  process.exit(0);
}

const readF = (ai, n) => {
  const a = A[ai], v = BV[a.bufferView], off = binOff + (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Float32Array(a.count * n);
  for (let i = 0; i < out.length; i++) out[i] = buf.readFloatLE(off + i * 4);
  return out;
};
const readI = (ai, bytes) => {
  const a = A[ai], v = BV[a.bufferView], off = binOff + (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Uint16Array(a.count);
  for (let i = 0; i < a.count; i++) out[i] = bytes === 2 ? buf.readUInt16LE(off + i * 2) : buf.readUInt32LE(off + i * 4);
  return out;
};
const copyView = (i) => {
  const v = BV[i];
  return buf.subarray(binOff + (v.byteOffset || 0), binOff + (v.byteOffset || 0) + v.byteLength);
};

const hullPrim = json.meshes[0].primitives[0];
const P = readF(hullPrim.attributes.POSITION, 3), N = readF(hullPrim.attributes.NORMAL, 3), UV = readF(hullPrim.attributes.TEXCOORD_0, 2);
const I = readI(hullPrim.indices, A[hullPrim.indices].componentType === 5123 ? 2 : 4);

// Weld by position so triangles sharing a seam stay in one component.
const key = (x, y, z) => `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
const keys = [];
for (let i = 0; i < P.length / 3; i++) keys.push(key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
const id = new Map();
for (const k of keys) if (!id.has(k)) id.set(k, id.size);
const par = [...Array(id.size).keys()];
const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[b] = a; };
for (let t = 0; t < I.length; t += 3) uni(id.get(keys[I[t]]), id.get(keys[I[t + 1]]));
for (let t = 0; t < I.length; t += 3) uni(id.get(keys[I[t]]), id.get(keys[I[t + 2]]));
const minY = new Map();
for (let i = 0; i < keys.length; i++) { const r = find(id.get(keys[i])); minY.set(r, Math.min(minY.get(r) ?? 1e9, P[i * 3 + 1])); }
const engRoots = new Set([...minY].filter(([, m]) => m < 0).map(([r]) => r));
const isEng = keys.map((k) => (engRoots.has(find(id.get(k))) ? 1 : 0));

const hullIdx = [], engIdxSrc = [];
for (let t = 0; t < I.length; t += 3) {
  const e = isEng[I[t]] + isEng[I[t + 1]] + isEng[I[t + 2]];
  if (e === 3) engIdxSrc.push(I[t], I[t + 1], I[t + 2]);
  else if (e === 0) hullIdx.push(I[t], I[t + 1], I[t + 2]);
  else throw new Error('mixed triangle between hull and engine');
}
if (!engIdxSrc.length) throw new Error('no outboard component found below y=0');

// Compact each side into its own vertex set and re-index.
function compact(idx, offset) {
  const map = new Map();
  for (const oi of idx) if (!map.has(oi)) map.set(oi, map.size);
  const n = map.size;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const out = new Uint16Array(idx.length);
  for (let t = 0; t < idx.length; t++) out[t] = map.get(idx[t]);
  for (const [oi, ni] of map) {
    pos[ni * 3] = P[oi * 3] - offset[0];
    pos[ni * 3 + 1] = P[oi * 3 + 1] - offset[1];
    pos[ni * 3 + 2] = P[oi * 3 + 2] - offset[2];
    nrm[ni * 3] = N[oi * 3]; nrm[ni * 3 + 1] = N[oi * 3 + 1]; nrm[ni * 3 + 2] = N[oi * 3 + 2];
    uv[ni * 2] = UV[oi * 2]; uv[ni * 2 + 1] = UV[oi * 2 + 1];
  }
  return { pos, nrm, uv, idx: out, n };
}
const hull = compact(hullIdx, [0, 0, 0]);
const eng = compact(engIdxSrc, PIVOT);

// Buffer layout: bv0-3 hull, bv4-6 mask (untouched), bv7 texture, bv8-11 engine.
const chunks = [];
const add = (b) => { const pad = (4 - (b.length % 4)) % 4; const seg = Buffer.concat([Buffer.from(b), Buffer.alloc(pad)]); const off = chunks.reduce((s, c) => s + c.length, 0); chunks.push(seg); return off; };
const f32 = (arr) => Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
const o = {
  hullP: add(f32(hull.pos)), hullN: add(f32(hull.nrm)), hullUv: add(f32(hull.uv)), hullI: add(f32(hull.idx)),
  maskP: add(copyView(5)), maskN: add(copyView(6)), maskI: add(copyView(7)),
  tex: add(copyView(4)),
  engP: add(f32(eng.pos)), engN: add(f32(eng.nrm)), engUv: add(f32(eng.uv)), engI: add(f32(eng.idx)),
};
const bin = Buffer.concat(chunks);

json.bufferViews = [
  { buffer: 0, byteOffset: o.hullP, byteLength: hull.pos.byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.hullN, byteLength: hull.nrm.byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.hullUv, byteLength: hull.uv.byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.hullI, byteLength: hull.idx.byteLength, target: 34963 },
  { buffer: 0, byteOffset: o.maskP, byteLength: BV[5].byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.maskN, byteLength: BV[6].byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.maskI, byteLength: BV[7].byteLength, target: 34963 },
  { buffer: 0, byteOffset: o.tex, byteLength: BV[4].byteLength },
  { buffer: 0, byteOffset: o.engP, byteLength: eng.pos.byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.engN, byteLength: eng.nrm.byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.engUv, byteLength: eng.uv.byteLength, target: 34962 },
  { buffer: 0, byteOffset: o.engI, byteLength: eng.idx.byteLength, target: 34963 },
];
const mn = (arr, n) => { const r = [Infinity, Infinity, Infinity]; for (let i = 0; i < arr.length / n; i++) for (let c = 0; c < n; c++) r[c] = Math.min(r[c], arr[i * n + c]); return r; };
const mx = (arr, n) => { const r = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < arr.length / n; i++) for (let c = 0; c < n; c++) r[c] = Math.max(r[c], arr[i * n + c]); return r; };
json.accessors = [
  { bufferView: 0, componentType: 5126, count: hull.n, type: 'VEC3', min: mn(hull.pos, 3), max: mx(hull.pos, 3) },
  { bufferView: 1, componentType: 5126, count: hull.n, type: 'VEC3' },
  { bufferView: 2, componentType: 5126, count: hull.n, type: 'VEC2' },
  { bufferView: 3, componentType: 5123, count: hull.idx.length, type: 'SCALAR' },
  { bufferView: 4, componentType: 5126, count: A[4].count, type: 'VEC3', min: A[4].min, max: A[4].max },
  { bufferView: 5, componentType: 5126, count: A[5].count, type: 'VEC3' },
  { bufferView: 6, componentType: 5123, count: A[6].count, type: 'SCALAR' },
  { bufferView: 8, componentType: 5126, count: eng.n, type: 'VEC3', min: mn(eng.pos, 3), max: mx(eng.pos, 3) },
  { bufferView: 9, componentType: 5126, count: eng.n, type: 'VEC3' },
  { bufferView: 10, componentType: 5126, count: eng.n, type: 'VEC2' },
  { bufferView: 11, componentType: 5123, count: eng.idx.length, type: 'SCALAR' },
];
json.meshes = [
  { name: json.meshes[0].name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: hullPrim.material }] },
  { name: json.meshes[1].name, primitives: [{ attributes: { POSITION: 4, NORMAL: 5 }, indices: 6 }] },
  { name: 'Engine', primitives: [{ attributes: { POSITION: 7, NORMAL: 8, TEXCOORD_0: 9 }, indices: 10, material: hullPrim.material }] },
];
json.nodes.push({ name: 'Engine', mesh: 2, translation: PIVOT });
json.scenes = [{ name: 'Scene', nodes: [...json.scenes[0].nodes, json.nodes.length - 1] }];
json.images = [{ bufferView: 7, mimeType: json.images[0].mimeType, name: json.images[0].name }];
json.buffers[0].byteLength = bin.length;

const jbuf = Buffer.from(JSON.stringify(json), 'utf8');
const jpad = Buffer.concat([jbuf, Buffer.alloc((4 - (jbuf.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jpad.length + 8 + bin.length, 8);
const jsonChunk = Buffer.alloc(8); jsonChunk.writeUInt32LE(jpad.length, 0); jsonChunk.writeUInt32LE(0x4e4f534a, 4);
const binChunk = Buffer.alloc(8); binChunk.writeUInt32LE(bin.length, 0); binChunk.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(FILE, Buffer.concat([header, jsonChunk, jpad, binChunk, bin]));
console.log(`split ${hull.idx.length / 3} hull + ${eng.idx.length / 3} engine triangles (mask untouched) in ${FILE}`);
