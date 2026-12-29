import * as THREE from 'three';
import type { Meta, StoryObj } from '@storybook/html';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import villageUrl from './assets/world/village.glb?url';
import { buildOceanScene, attachOrbit, orbitCamera } from './ocean';
import { HELM, buildBoat } from './boatModel';
import { addLandmarks } from './landmarks';
import { buildPerson } from './people';
import { addMoored, prepareVillage } from './villageScene';
import { villageDocks } from '../shared/villageManifest';
import { berthPoint } from '../shared/docks';

// The baked village: the same village.glb and islands the game renders. The world
// is authored in assets/blender/templates/game_scene.blend.

const meta: Meta = { title: 'Villages/Baked', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;

/** A canvas + host filling the story frame. */
function stage(): { host: HTMLDivElement; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const host = document.createElement('div');
  host.style.cssText = 'position:relative;width:100%;height:100%;min-height:100vh;overflow:hidden';
  host.appendChild(canvas);
  return { host, canvas };
}

/** The village and everything round it, as the game draws them. */
function world(build: ReturnType<typeof buildOceanScene>): void {
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(villageUrl, (g) => {
    prepareVillage(g.scene);
    build.scene.add(g.scene);
    build.invalidateShadows();
  });
  addLandmarks(build.scene);
  addMoored(build.scene)(() => 0, 0, 0, build.camera, Infinity);
}

/** The whole baked village, viewed from above Kg Lurong Sikuna. */
function village(): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const orbit = attachOrbit(host, { yaw: 0, pitch: 1.5, distance: 220 }, { maxDistance: 900 });
  const pivot = new THREE.Vector3(0, 0, -60);

  world(build);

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

export const bakedVillage: Story = { name: 'Baked village', render: () => village() };

/**
 * The social preview image: a boat at the Kg Lurong Sikuna Tambing, village behind
 * it. Built from the same village and boat code the game uses, so the card can
 * never show something the game does not.
 */
function preview(): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const berth = berthPoint(villageDocks()[0]);
  const pivot = new THREE.Vector3(berth[0], 2, berth[2] - 8);
  const orbit = attachOrbit(host, { yaw: Math.PI, pitch: 0.3, distance: 22 });

  const { root } = buildBoat();
  const driver = buildPerson('boatman', '#e8e4da', { sit: true }).root;
  driver.position.set(...HELM);
  root.add(driver);
  root.position.set(berth[0], 0, berth[2]);
  build.scene.add(root);
  world(build);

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

export const social: Story = { name: 'Preview (boat at village)', render: () => preview() };
