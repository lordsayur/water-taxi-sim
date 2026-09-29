import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import boatUrl from './assets/boat.glb?url';
import { buildOceanScene } from './ocean';

// One story per custom model, each rendering that model on the game's water so
// its height relative to the waterline is visible. The ocean, sky and lights come
// from client/ocean.ts, the same module the game uses, so a story and the game
// can never disagree about where the water is.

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

export interface ModelStoryOptions {
  /** Show the 8 m boat alongside, for scale. */
  boat?: boolean;
  /** Yaw of the camera, radians. */
  yaw?: number;
  /** Extra margin around the model's height when framing. */
  margin?: number;
}

/**
 * Render `name` on the water as a story. The model keeps its authored scale and
 * its keel at y=0 (waterline), exactly as the game places it, so the visible
 * stilt height is the real one.
 */
export function modelStory(name: string, opts: ModelStoryOptions = {}): HTMLElement {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;inset:0;overflow:hidden';
  host.appendChild(canvas);

  const { renderer, scene, camera, update, resize } = buildOceanScene(canvas);
  const loader = new GLTFLoader();
  const url = modelUrls[`./assets/models/${name}.glb`];

  const box = new THREE.Box3();
  const target = new THREE.Vector3();
  let ready = false;

  loader.load(url, (gltf) => {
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
    scene.add(model);
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    box.getCenter(target);
    // Look at mid-height, not the keel, so the waterline stays on screen.
    target.y = Math.max(1.0, (box.max.y - box.min.y) * 0.5);
    ready = true;
  });

  if (opts.boat) {
    loader.load(boatUrl, (gltf) => {
      const boat = gltf.scene;
      boat.scale.setScalar(8 / new THREE.Box3().setFromObject(boat).getSize(new THREE.Vector3()).x);
      boat.rotation.y = -Math.PI / 2;
      boat.updateMatrixWorld(true);
      const hull = new THREE.Box3();
      boat.traverse((o) => {
        if (o.name === 'BoatHull') hull.setFromObject(o);
      });
      const b = hull.isEmpty() ? new THREE.Box3().setFromObject(boat) : hull;
      const c = b.getCenter(new THREE.Vector3());
      boat.position.set(12 - c.x, -0.55 - b.min.y, -c.z);
      boat.traverse((o) => {
        if (o instanceof THREE.Mesh) o.renderOrder = 0;
      });
      scene.add(boat);
    });
  }

  const yaw = opts.yaw ?? 0.6;
  const margin = opts.margin ?? 1.25;
  let last = 0;
  const start = performance.now() / 1000;

  function frame(now: number) {
    const t = now / 1000 - start;
    const dt = Math.min(t - last, 0.1) || 0;
    last = t;
    if (ready) {
      const height = Math.max(box.max.y - box.min.y, 4);
      const distance = (height * margin) / Math.tan((camera.fov * Math.PI) / 360);
      camera.position.set(
        target.x - Math.sin(yaw) * distance,
        target.y + distance * 0.35,
        target.z - Math.cos(yaw) * distance,
      );
      camera.lookAt(target.x, target.y, target.z);
    }
    update(t, target.x, target.z);
    renderer.render(scene, camera);
    void dt;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const obs = new ResizeObserver(() => {
    const r = host.getBoundingClientRect();
    resize(r.width || innerWidth, r.height || innerHeight);
  });
  obs.observe(host);
  resize(innerWidth, innerHeight);

  return host;
}

/** A story that lays out several models in a row over one water surface. */
export function modelLineup(names: string[], spacing = 26): HTMLElement {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;inset:0;overflow:hidden';
  host.appendChild(canvas);

  const { renderer, scene, camera, update, resize } = buildOceanScene(canvas);
  const loader = new GLTFLoader();
  const label = document.createElement('div');
  label.style.cssText =
    'position:absolute;left:0;right:0;bottom:0;padding:8px;background:rgba(0,0,0,.55);color:#eef;' +
    'font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;z-index:2';
  label.textContent = names.map((n, i) => `${i + 1}. ${n}`).join('   ');
  host.appendChild(label);

  let remaining = names.length;
  names.forEach((name, i) => {
    loader.load(modelUrls[`./assets/models/${name}.glb`], (gltf) => {
      const model = gltf.scene;
      model.position.x = (i - (names.length - 1) / 2) * spacing;
      model.traverse((o) => {
        if (o instanceof THREE.Mesh) o.renderOrder = 0;
      });
      scene.add(model);
      remaining--;
    });
  });

  const span = names.length * spacing;
  const start = performance.now() / 1000;
  function frame(now: number) {
    const t = now / 1000 - start;
    // Frame the whole row: back off by half the span over the tangent of half
    // the horizontal FOV, plus a little headroom.
    const halfFov = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const distance = (span * 0.5) / Math.tan(halfFov) + 12;
    camera.position.set(0, distance * 0.28, -distance);
    camera.lookAt(0, 5, 0);
    update(t, 0, 0);
    renderer.render(scene, camera);
    void remaining;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  new ResizeObserver(() => {
    const r = host.getBoundingClientRect();
    resize(r.width || innerWidth, r.height || innerHeight);
  }).observe(host);
  resize(innerWidth, innerHeight);
  return host;
}