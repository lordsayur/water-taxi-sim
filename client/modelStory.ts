import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import boatUrl from './assets/boat.glb?url';
import { attachOrbit, buildOceanScene, orbitCamera, type OrbitState } from './ocean';
import { COMPOSITES, PREFAB_SCALE, assemble, measure, placePrefab, type PrefabPlacement } from './prefabs';
import { receiverFor } from '../shared/receivers';

// One story per custom model, each rendering that model on the game's water so
// its height relative to the waterline is visible. Every model is placed through
// client/prefabs.ts, the same contract the game uses, at the game's DECK_Y, so a
// story and the game can never disagree about size, waterline or relative
// height — what the story shows submerged is submerged in the game.

// Every exported model, keyed by basename, discovered the same way the game does.
const modelUrls = import.meta.glob('./assets/models/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

function modelName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1, -'.glb'.length);
}

export const MODEL_NAMES = Object.keys(modelUrls).map(modelName).sort();

const BOAT_X = 12;
const BOAT_LENGTH = 8;

/** A canvas + host filling the story frame, with touch gestures enabled. */
function stage(): { host: HTMLDivElement; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
  const host = document.createElement('div');
  host.style.cssText = 'position:relative;width:100%;height:100%;min-height:100vh;overflow:hidden';
  host.appendChild(canvas);
  return { host, canvas };
}

/** Load a model at authored scale, with the material tweaks the game applies. */
function loadModel(
  loader: GLTFLoader,
  name: string,
  onLoaded: (model: THREE.Object3D) => void,
): void {
  loader.load(modelUrls[`./assets/models/${name}.glb`], (gltf) => {
    const model = gltf.scene;
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.renderOrder = 0;
        const m = o.material as THREE.MeshStandardMaterial;
        if (m.isMeshStandardMaterial) {
          m.roughness = Math.max(m.roughness, 0.8);
          m.metalness = 0;
        }
      }
    });
    onLoaded(model);
  });
}

/**
 * Load every GLB a name needs: one file for a plain model, or each part of a
 * composite (the bridge), assembled the same way the game assembles it. Resolves
 * to null if any part is missing, so a half-built unit is never shown.
 */
function loadPrefabSource(
  loader: GLTFLoader,
  name: string,
  onLoaded: (source: THREE.Object3D) => void,
): void {
  const partNames = COMPOSITES[name]?.map((p) => p.name) ?? [name];
  const sources = new Map<string, THREE.Object3D>();
  let pending = partNames.length;
  for (const part of partNames) {
    loadModel(loader, part, (model) => {
      sources.set(part, model);
      if (--pending === 0) {
        const assembled = assemble(name, sources);
        if (assembled) onLoaded(assembled);
      }
    });
  }
}

/** The 8 m boat, keel on the waterline, offset to +x for scale. */
function loadBoat(loader: GLTFLoader, x: number, onLoaded: (boat: THREE.Object3D) => void): void {
  loader.load(boatUrl, (gltf) => {
    const boat = gltf.scene;
    boat.scale.setScalar(BOAT_LENGTH / new THREE.Box3().setFromObject(boat).getSize(new THREE.Vector3()).x);
    boat.rotation.y = -Math.PI / 2;
    boat.updateMatrixWorld(true);
    const hull = new THREE.Box3();
    boat.traverse((o) => {
      if (o.name === 'BoatHull') hull.setFromObject(o);
    });
    const b = hull.isEmpty() ? new THREE.Box3().setFromObject(boat) : hull;
    const c = b.getCenter(new THREE.Vector3());
    boat.position.set(x - c.x, -0.55 - b.min.y, -c.z);
    boat.traverse((o) => {
      if (o instanceof THREE.Mesh) o.renderOrder = 0;
    });
    onLoaded(boat);
  });
}

/** Distance that fits a sphere of `radius` centred on the pivot into view. */
function fitDistance(camera: THREE.PerspectiveCamera, radius: number): number {
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const aspect = camera.aspect || 1;
  const hFov = Math.atan(Math.tan(half) * aspect);
  return Math.min(160, Math.max(10, (radius / Math.sin(Math.min(half, hFov))) * 1.15));
}

/** Radius of the smallest sphere around `pivot` that contains `box`. */
function sphereRadius(box: THREE.Box3, pivot: THREE.Vector3): number {
  const center = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const modelRadius = Math.hypot(half.x, half.y, half.z);
  return center.distanceTo(pivot) + modelRadius;
}

/** The world-space bounds of a placed prefab, for framing the camera on it. */
function prefabBox(placement: PrefabPlacement): THREE.Box3 {
  return new THREE.Box3().setFromObject(placement.object);
}

function runFrame(
  build: ReturnType<typeof buildOceanScene>,
  pivot: THREE.Vector3,
  orbit: { state: OrbitState },
  onFrame?: () => void,
): void {
  const start = performance.now() / 1000;
  function frame(now: number) {
    const t = now / 1000 - start;
    onFrame?.();
    orbitCamera(build.camera, pivot, orbit.state.yaw, orbit.state.pitch, orbit.state.distance);
    build.update(t, pivot.x, pivot.z);
    build.renderer.render(build.scene, build.camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function observeSize(host: HTMLElement, resize: (w: number, h: number) => void): void {
  const apply = () => {
    const r = host.getBoundingClientRect();
    resize(r.width || innerWidth, r.height || innerHeight);
  };
  new ResizeObserver(apply).observe(host);
  requestAnimationFrame(apply);
}

export interface ModelStoryOptions {
  /** Show the 8 m boat alongside, for scale. */
  boat?: boolean;
  /** Initial orbit state. */
  orbit?: Partial<OrbitState>;
  /**
   * Scale the prefab so its largest dimension equals this many metres. Omit to
   * use the game's PREFAB_SCALE, which shows the model's true relative height.
   */
  targetSize?: number;
  /**
   * Place one bridge at this model's receiver (client/receivers.ts), so the
   * story shows whether the bridge meets the building where it should.
   */
  bridge?: boolean;
}

/**
 * Render `name` on the water as a story. The model is placed through the game's
 * prefab layer at the game's DECK_Y, so its height relative to the waterline is
 * exactly the game's. With `bridge`, one bridge unit sits at the model's
 * receiver to confirm the connection. Drag to orbit, wheel or pinch to zoom.
 */
export function modelStory(name: string, opts: ModelStoryOptions = {}): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const loader = new GLTFLoader();

  // The camera pivots on the waterline, midway between the model and the boat,
  // so both stay framed as the view orbits.
  const pivot = new THREE.Vector3(opts.boat ? BOAT_X / 2 : 0, 2.5, 0);
  const orbit = attachOrbit(host, { yaw: 0.6, pitch: 0.42, distance: 20, ...opts.orbit });

  let framed = false;
  let box: THREE.Box3 | null = null;
  let placement: PrefabPlacement | null = null;
  let pending = 1 + (opts.bridge ? 1 : 0);
  const placed: THREE.Object3D[] = [];
  const done = () => {
    if (--pending === 0) {
      // Fit the placed prefabs only -- never the ocean plane, which is huge.
      box = new THREE.Box3();
      for (const o of placed) box.union(new THREE.Box3().setFromObject(o));
      framed = false;
    }
  };

  loadPrefabSource(loader, name, (source) => {
    // The game's DECK_Y (the prefab default), so the waterline in the story is
    // the waterline in the game.
    placement = placePrefab(source, name, 0, 0, 0, { targetSize: opts.targetSize });
    build.scene.add(placement.object);
    placed.push(placement.object);
    done();
  });
  if (opts.bridge) {
    // One bridge at the receiver, aligned to the building's own yaw (0 here, as
    // placePrefab leaves the model unrotated). Both use the game scale, so the
    // join is shown at true relative size.
    const r = receiverFor(name);
    loadPrefabSource(loader, 'bridge', (bridge) => {
      // The receiver is the connector's centre in model space; placePrefab
      // recentres a model on its bounds, so shift the receiver by the building's
      // bounds centre, then to world metres.
      const m = measure(name);
      const cx = (m.min[0] + m.max[0]) / 2;
      const cz = (m.min[2] + m.max[2]) / 2;
      const x = ((r?.x ?? 0) - cx) * PREFAB_SCALE;
      const z = ((r?.z ?? 0) - cz) * PREFAB_SCALE;
      const { object } = placePrefab(bridge, 'bridge', x, z, 0);
      build.scene.add(object);
      placed.push(object);
      done();
    });
  }
  if (opts.boat) loadBoat(loader, BOAT_X, (boat) => build.scene.add(boat));

  runFrame(build, pivot, orbit, () => {
    if (box && !framed) {
      // Include the boat's extent when fitting, so both stay framed.
      const bounds = box.clone();
      if (opts.boat) bounds.expandByPoint(new THREE.Vector3(BOAT_X + 4, 2, 4));
      orbit.state.distance = fitDistance(build.camera, sphereRadius(bounds, pivot));
      framed = true;
    }
  });
  observeSize(host, build.resize);
  return host;
}

/** A story that lays out several models in a row over one water surface. */
export function modelLineup(names: string[], spacing = 20): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const loader = new GLTFLoader();

  const orbit = attachOrbit(
    host,
    { yaw: 0, pitch: 0.3, distance: 90 },
    { minDistance: 20, maxDistance: 400 },
  );
  const pivot = new THREE.Vector3(0, 4, 0);

  const label = document.createElement('div');
  label.style.cssText =
    'position:absolute;left:0;right:0;bottom:0;padding:8px;background:rgba(0,0,0,.55);color:#eef;' +
    'font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;z-index:2';
  label.textContent = names.map((n, i) => `${i + 1}. ${n}`).join('   ');
  host.appendChild(label);

  let loaded = 0;
  let framed = false;
  const bounds = new THREE.Box3();
  names.forEach((name, i) => {
    loadPrefabSource(loader, name, (source) => {
      const placement = placePrefab(source, name, 0, 0, 0);
      // placePrefab centred it on the origin; shift the column, don't replace x.
      placement.object.position.x += (i - (names.length - 1) / 2) * spacing;
      bounds.union(prefabBox(placement));
      build.scene.add(placement.object);
      loaded++;
    });
  });

  runFrame(build, pivot, orbit, () => {
    // Fit once every model has reported its bounds (they arrive in any order).
    if (loaded === names.length && !framed) {
      orbit.state.distance = fitDistance(build.camera, sphereRadius(bounds, pivot));
      framed = true;
    }
  });
  observeSize(host, build.resize);
  return host;
}
