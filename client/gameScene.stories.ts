import * as THREE from 'three';
import type { Meta, StoryObj } from '@storybook/html';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import villageUrl from './assets/world/village.glb?url';
import { addLandmarks } from './landmarks';
import { prepareVillage } from './villageScene';
import { buildOceanScene, attachFly } from './ocean';
import sceneJson from './scene.manifest.json';

// The game scene's environment — sun, hemisphere light, camera lens and water
// size — authored in assets/blender/templates/game_scene.blend and baked to
// client/scene.manifest.json. The template links every village organism, so the
// assembled world (client/assets/world/village.glb) is rendered here too, as the
// game renders it. This story lets you FLY around (not the game's chase orbit),
// so the scene can be inspected from anywhere. Click the canvas to capture the
// mouse; WASD to move, Q/E down/up, Shift to sprint, Esc to release.

const env = sceneJson as unknown as {
  sun: { dir: [number, number, number]; color: [number, number, number]; intensity: number };
  hemisphere: { sky: [number, number, number]; ground: [number, number, number]; intensity: number };
  camera: { fov: number; near: number; far: number };
  water: { size: number };
};

const meta: Meta = { title: 'Scenes/Game scene', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;

function sceneStory(): HTMLElement {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair';
  const host = document.createElement('div');
  host.style.cssText = 'position:relative;width:100%;height:100%;min-height:100vh;overflow:hidden';
  host.appendChild(canvas);

  const build = buildOceanScene(canvas);
  addLandmarks(build.scene);
  build.camera.position.set(30, 20, 60);

  // The composed world: every village organism linked by the template, baked to
  // village.glb. One load; the game renders this same file.
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(villageUrl, (gltf) => {
    prepareVillage(gltf.scene);
    build.scene.add(gltf.scene);
    build.invalidateShadows();
  });

  const fly = attachFly(canvas, { yaw: -0.4, pitch: -0.25 });

  const legend = document.createElement('div');
  legend.style.cssText =
    'position:absolute;left:12px;top:12px;padding:10px 14px;background:rgba(8,20,32,.72);color:#eef;' +
    'font:12px/1.5 ui-monospace,monospace;border-radius:8px;pointer-events:none;white-space:pre';
  legend.textContent =
    'GAME SCENE  (from game_scene.blend)\n' +
    `sun dir   ${env.sun.dir.map((v) => v.toFixed(2)).join(', ')}  intensity ${env.sun.intensity}\n` +
    `hemi      sky ${env.hemisphere.sky.join(', ')}  ground ${env.hemisphere.ground.join(', ')}\n` +
    `camera    fov ${env.camera.fov}  near ${env.camera.near}  far ${env.camera.far}\n` +
    `water     ${env.water.size} m\n\n` +
    'click to fly · WASD move · Q/E down/up · Shift sprint · Esc release';
  host.appendChild(legend);

  let last = performance.now() / 1000;
  const frame = (now: number) => {
    const t = now / 1000;
    const dt = Math.min(t - last, 0.1);
    last = t;
    fly.update(build.camera, dt);
    build.update(t, build.camera.position.x, build.camera.position.z);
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

export const Fly: Story = { name: 'Environment (fly)', render: () => sceneStory() };
