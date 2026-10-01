import * as THREE from 'three';
import type { Meta, StoryObj } from '@storybook/html';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import boatUrl from './assets/boat.glb?url';
import { buildOceanScene, attachOrbit, orbitCamera } from './ocean';
import { addVillages, layoutVillages, villageModelNames } from './villageScene';
import { placePrefab } from './prefabs';
import { buildAuthoredVillage } from '../shared/authoredVillage';
import { BRIDGE_SPAN, modelFootprint, modelReceiver } from '../shared/villageLayout';
import { REGION_ORIGIN } from '../shared/worldDocks';
import { DOCKS, berthPoint } from '../shared/docks';

// A whole generated village, built by the same code the game uses
// (client/villageScene.ts), so what you see here is what the game places.

const meta: Meta = { title: 'Villages/Grid', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;

const urls = import.meta.glob('./assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** A canvas + host filling the story frame. */
function stage(): { host: HTMLDivElement; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const host = document.createElement('div');
  host.style.cssText = 'position:relative;width:100%;height:100%;min-height:100vh;overflow:hidden';
  host.appendChild(canvas);
  return { host, canvas };
}

/** Load the game's 8 m boat, keel on the waterline, as the game builds it. */
function loadBoat(loader: GLTFLoader, onLoaded: (boat: THREE.Object3D) => void): void {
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
    boat.position.set(-c.x, -0.55 - b.min.y, -c.z);
    onLoaded(boat);
  });
}

/** A whole village with the boat tied up at its Tambing. */
function village(seed: number): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const orbit = attachOrbit(host, { yaw: 0, pitch: 1.5, distance: 120 }, { maxDistance: 700 });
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

/**
 * The hand-authored region from the design sketch: four Tambings, a central
 * block of houses on two long level bridges, a school above, two flyover ramps
 * and a south-west spur. Built from shared/authoredVillage.ts.
 */
function authored(): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const [ox, oz] = REGION_ORIGIN;
  const pivot = new THREE.Vector3(ox + 120, 0, oz + 75);
  const orbit = attachOrbit(host, { yaw: 0, pitch: 1.25, distance: 330 }, { maxDistance: 600 });

  const villages = [buildAuthoredVillage({ origin: REGION_ORIGIN, footprint: modelFootprint, receiver: modelReceiver, seed: 7 })];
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

export const authoredRegion: Story = { name: 'Authored region (sketch)', render: () => authored() };

/**
 * The social preview image: a boat at the Ferry Terminal Tambing, village behind
 * it. Built from the same village and boat code the game uses, so the card can
 * never show something the game does not.
 */
function preview(): HTMLElement {
  const { host, canvas } = stage();
  const build = buildOceanScene(canvas);
  const berth = berthPoint(DOCKS[0]);
  const pivot = new THREE.Vector3(berth[0], 2, berth[2] - 8);
  const orbit = attachOrbit(host, { yaw: Math.PI, pitch: 0.3, distance: 22 });

  const villages = layoutVillages(1);
  const loader = new GLTFLoader();
  const sources = new Map<string, THREE.Object3D>();
  let boat: THREE.Object3D | null = null;
  let driverAdded = false;
  // The driver is added once both the boat and the character model have loaded.
  const addDriver = () => {
    const src = sources.get('awang_bro');
    if (!boat || !src || driverAdded) return;
    boat.add(placePrefab(src, 'awang_bro', 0, -1.7, 0, { deckHeight: 0 }).object);
    driverAdded = true;
  };
  loadBoat(loader, (b) => {
    boat = b;
    b.position.set(berth[0], -0.55, berth[2]);
    b.rotation.y = 0; // bow faces +z, toward the village spine
    build.scene.add(b);
    addDriver();
  });

  const names = [...villageModelNames(villages)].filter((n) => urls[`./assets/models/${n}.glb`]);
  let pending = names.length;
  for (const name of names) {
    loader.load(urls[`./assets/models/${name}.glb`], (g) => {
      sources.set(name, g.scene);
      if (--pending === 0) addVillages(build.scene, sources, villages);
      addDriver();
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

export const social: Story = { name: 'Preview (boat at village)', render: () => preview() };