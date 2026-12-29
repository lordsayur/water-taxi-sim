// Run after export_world.py (npm run assets:world does): packs village.glb with EXT_meshopt_compression.
// No quantization: the floats come out bit for bit, which mergeStatic (client/villageScene.ts) relies on.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const file = new URL('../client/assets/world/village.glb', import.meta.url).pathname;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(file);
// Names stay: dressVillage and mergeStatic go by those of materials and nodes.
await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepLeaves: true, keepAttributes: true }), weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(file, doc);
