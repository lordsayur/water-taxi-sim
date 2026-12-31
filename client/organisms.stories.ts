import * as THREE from 'three';
import type { Meta, StoryObj } from '@storybook/html';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { prepareVillage } from './villageScene';
import { buildOceanScene, attachOrbit, orbitCamera } from './ocean';

// One story per organism scene, each rendering that village's baked GLB
// (client/assets/scenes/village_<i>.glb, from
// assets/blender/organisms/village_<i>.blend). The whole-world template view is
// Scenes/Game scene; this shows a single authored village in isolation. The
// stories are built from the exported files, so a new organism appears here
// automatically after `npm run assets:scenes`.

const sceneUrls = import.meta.glob('./assets/scenes/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

function sceneName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1, -'.glb'.length);
}

const SCENE_NAMES = Object.keys(sceneUrls).map(sceneName).sort();

const meta: Meta = { title: 'Scenes/Organisms', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;

function stage(): { host: HTMLDivElement; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const host = document.createElement('div');
  host.style.cssText = 'position:relative;width:100%;height:100%;min-height:100vh;overflow:hidden';
  host.appendChild(canvas);
  return { host, canvas };
}

/** The whole organism, framed by its own bounds so its extent is visible. */
function organismStory(name: string): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const orbit = attachOrbit(host, { yaw: 0, pitch: 0.5, distance: 220 }, { maxDistance: 900 });
  const pivot = new THREE.Vector3(0, 0, 0);

  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(sceneUrls[`./assets/scenes/${name}.glb`], (gltf) => {
    prepareVillage(gltf.scene);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    box.getCenter(pivot);
    build.scene.add(gltf.scene);
    build.invalidateShadows();
    // Fit the camera to the organism's extent.
    const size = box.getSize(new THREE.Vector3()).length();
    orbit.state.distance = Math.max(60, size * 0.9);
  });

  const start = performance.now() / 1000;
  const frame = (now: number) => {
    orbitCamera(build.camera, pivot, orbit.state.yaw, orbit.state.pitch, orbit.state.distance);
    build.update(now / 1000 - start, pivot.x, pivot.z);
    build.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const apply = () => {
    const r = host.getBoundingClientRect();
    build.resize(r.width || innerWidth, r.height || innerHeight);
  };
  new ResizeObserver(apply).observe(host);
  requestAnimationFrame(apply);
  return host;
}

// One named story per organism, built from the exported files.
export const village_0: Story = { name: 'village_0', render: () => organismStory('village_0') };
export const village_1: Story = { name: 'village_1', render: () => organismStory('village_1') };
export const village_2: Story = { name: 'village_2', render: () => organismStory('village_2') };
export const village_3: Story = { name: 'village_3', render: () => organismStory('village_3') };
export const village_4: Story = { name: 'village_4', render: () => organismStory('village_4') };
export const village_5: Story = { name: 'village_5', render: () => organismStory('village_5') };
export const village_6: Story = { name: 'village_6', render: () => organismStory('village_6') };
export const village_7: Story = { name: 'village_7', render: () => organismStory('village_7') };
export const village_8: Story = { name: 'village_8', render: () => organismStory('village_8') };
export const village_9: Story = { name: 'village_9', render: () => organismStory('village_9') };
export const village_10: Story = { name: 'village_10', render: () => organismStory('village_10') };
export const village_11: Story = { name: 'village_11', render: () => organismStory('village_11') };
export const village_12: Story = { name: 'village_12', render: () => organismStory('village_12') };
export const village_13: Story = { name: 'village_13', render: () => organismStory('village_13') };
export const village_14: Story = { name: 'village_14', render: () => organismStory('village_14') };
export const village_15: Story = { name: 'village_15', render: () => organismStory('village_15') };
export const village_16: Story = { name: 'village_16', render: () => organismStory('village_16') };

// A directory listing, so a newly exported organism is visible even before a
// story is hand-added for it.
export const Index: Story = {
  name: 'Index',
  render: () => {
    const host = document.createElement('div');
    host.style.cssText = 'padding:16px;font:13px/1.6 ui-monospace,monospace;background:#111;color:#eef';
    host.innerHTML =
      `<div style="padding-bottom:8px">Organism scenes (client/assets/scenes):</div>` +
      SCENE_NAMES.map((n) => `<div>${n}</div>`).join('');
    return host;
  },
};
