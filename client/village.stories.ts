import * as THREE from 'three';
import type { Meta, StoryObj } from '@storybook/html';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildOceanScene, attachOrbit, orbitCamera } from './ocean';
import { addVillages, layoutVillages, villageModelNames } from './villageScene';
import { DOCKS } from '../shared/docks';

// A whole generated village, built by the same code the game uses
// (client/villageScene.ts), so what you see here is what the game places.

const meta: Meta = { title: 'Villages/Grid', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;

const urls = import.meta.glob('./assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

function village(seed: number): HTMLElement {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const host = document.createElement('div');
  host.style.cssText = 'position:relative;width:100%;height:100%;min-height:100vh;overflow:hidden';
  host.appendChild(canvas);
  const build = buildOceanScene(canvas);
  const orbit = attachOrbit(host, { yaw: 0, pitch: 1.5, distance: 90 }, { maxDistance: 600 });
  const pivot = new THREE.Vector3(DOCKS[0].pos[0], 0, DOCKS[0].pos[2] - 42);

  const villages = layoutVillages(seed);
  const loader = new GLTFLoader();
  const sources = new Map<string, THREE.Object3D>();
  const names = [...villageModelNames(villages)].filter((n) => urls[`./assets/models/${n}.glb`]);
  let pending = names.length;
  for (const name of names) {
    loader.load(urls[`./assets/models/${name}.glb`], (g) => {
      sources.set(name, g.scene);
      if (--pending === 0) addVillages(build.scene, sources, villages);
    });
  }

  const start = performance.now() / 1000;
  const frame = (now: number) => {
    orbitCamera(build.camera, pivot, orbit.state.yaw, orbit.state.pitch, orbit.state.distance);
    build.update(now / 1000 - start, pivot.x, pivot.z);
    build.renderer.render(build.scene, build.camera);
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

export const seed1: Story = { render: () => village(1) };
export const seed2: Story = { render: () => village(2) };