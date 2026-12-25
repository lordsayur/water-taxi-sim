import * as THREE from 'three';
import type { Meta, StoryObj } from '@storybook/html';
import { BASE_BOAT, HELM, LIVERIES, PARTS, SEATS, buildBoat, type Fit, type Slot } from './boatModel';
import { buildPerson } from './people';
import { attachOrbit, buildOceanScene, orbitCamera } from './ocean';

// The boat yard: every slot in PARTS is a control, so a new part shows up here by itself.

type Args = Fit & { livery: number; crew: boolean };
const slots = Object.keys(PARTS) as Slot[];

const meta: Meta<Args> = {
  title: 'Models/Boat',
  parameters: { layout: 'fullscreen' },
  argTypes: {
    ...Object.fromEntries(slots.map((s) => [s, { control: 'select', options: Object.keys(PARTS[s]) }])),
    livery: { control: { type: 'range', min: 0, max: LIVERIES.length - 1, step: 1 } },
  },
  args: { ...Object.fromEntries(slots.map((s) => [s, BASE_BOAT[s]])), livery: 0, crew: true },
};
export default meta;

export const Yard: StoryObj<Args> = {
  render: ({ livery, crew, ...fit }) => {
    const host = document.createElement('div');
    host.style.cssText = 'position:relative;width:100%;min-height:100vh;overflow:hidden';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
    host.appendChild(canvas);
    const build = buildOceanScene(canvas);
    const boat = buildBoat({ ...fit, paint: LIVERIES[livery] });
    if (crew) {
      const seat = (p: THREE.Object3D, at: [number, number, number]) => boat.root.add(p) && p.position.set(...at);
      seat(buildPerson('boatman', '#e8e4da', { sit: true }).root, HELM);
      seat(buildPerson('woman', '#8e4a86', { sit: true, seed: 1 }).root, SEATS[0]);
      seat(buildPerson('man', '#2f7f6d', { sit: true, seed: 2 }).root, SEATS[3]);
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
