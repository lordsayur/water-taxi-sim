import * as THREE from 'three';
import type { Meta, StoryObj } from '@storybook/html';
import { BASE_BOAT, HELM, LIVERIES, PARTS, aboard, buildBoat, facing, seatsOf, type Fit, type Slot } from './boatModel';
import { buildPerson } from './people';
import { PROPS, STICKERS, type PropKey, type StickerKey } from '../shared/rig';
import { attachOrbit, buildOceanScene, orbitCamera } from './ocean';

// The boat yard: every slot in PARTS is a control, so a new part shows up here by itself.

type Args = Fit & { livery: number; crew: boolean; sticker: StickerKey | ''; ink: string; neon: string; words: string; props: PropKey[]; wear: number };
const slots = Object.keys(PARTS) as Slot[];

const meta: Meta<Args> = {
  title: 'Models/Boat',
  parameters: { layout: 'fullscreen' },
  argTypes: {
    ...Object.fromEntries(slots.map((s) => [s, { control: 'select', options: Object.keys(PARTS[s]) }])),
    livery: { control: { type: 'range', min: 0, max: LIVERIES.length - 1, step: 1 } },
    sticker: { control: 'select', options: ['', ...Object.keys(STICKERS)] },
    ink: { control: 'color' },
    neon: { control: 'color' },
    wear: { control: { type: 'range', min: 0, max: 3, step: 1 } },
    props: { control: 'check', options: Object.keys(PROPS) },
  },
  args: { ...Object.fromEntries(slots.map((s) => [s, BASE_BOAT[s]])), livery: 0, crew: true, sticker: 'songket', ink: '#e2b22c', neon: '', words: '', props: ['banner', 'cat', 'figurehead'], wear: 0 },
};
export default meta;

export const Yard: StoryObj<Args> = {
  render: ({ livery, crew, ...rest }) => {
    const host = document.createElement('div');
    host.style.cssText = 'position:relative;width:100%;min-height:100vh;overflow:hidden';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
    host.appendChild(canvas);
    const build = buildOceanScene(canvas);
    const boat = buildBoat({ ...rest, paint: LIVERIES[livery] });
    if (crew) {
      const seat = (p: THREE.Object3D, at: [number, number, number], yaw = 0) => {
        boat.root.add(p);
        p.position.set(...at);
        p.rotation.y = yaw;
      };
      seat(buildPerson('boatman', '#e8e4da', { sit: true }).root, aboard(HELM, rest.hull));
      seatsOf(rest.hull).forEach((at, i) => { if (i % 3 !== 2) seat(buildPerson(i % 2 ? 'man' : 'woman', i % 2 ? '#2f7f6d' : '#8e4a86', { sit: true, seed: i }).root, at, facing(at)); });
    }
    build.scene.add(boat.root);
    const orbit = attachOrbit(host, { yaw: 2.4, pitch: 0.35, distance: 9 }, { minDistance: 3 });
    const pivot = new THREE.Vector3(0, 0.4, 0);
    const start = performance.now();
    const frame = () => {
      orbitCamera(build.camera, pivot, orbit.state.yaw, orbit.state.pitch, orbit.state.distance);
      build.update((performance.now() - start) / 1000, 0, 0);
      build.render();
      if (host.isConnected || performance.now() - start < 2000) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    new ResizeObserver(() => build.resize(host.clientWidth || innerWidth, host.clientHeight || innerHeight)).observe(host);
    return host;
  },
};
