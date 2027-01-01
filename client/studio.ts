import * as THREE from 'three';
import type { Look } from '../shared/rig';
import { buildBoat, type Boat } from './boatModel';

// Pictures of what is for sale, taken of the models themselves: with the game's own renderer, in a
// corner of its canvas just before the river is drawn over it, one a frame. And one boat that
// turns under a finger.

export interface Shot {
  /** Names the picture, which is kept: the same key is never taken twice. */
  key: string;
  /** A boat to dress, or anything else to stand there. */
  look?: Look;
  model?: () => THREE.Object3D;
  /** Where it is seen from (0 is dead ahead), and the glow round it if the lights are down. */
  yaw?: number;
  pitch?: number;
  glow?: string;
}
const [W, H] = [300, 200];

export function makeStudio(renderer: THREE.WebGLRenderer, calm: () => boolean) {
  const scene = new THREE.Scene();
  const [day, night] = [new THREE.Color('#2f6377'), new THREE.Color('#0a141d')];
  scene.background = day;
  const [sky, sun, back] = [new THREE.HemisphereLight('#dcefff', '#6b7d78', 1.7), new THREE.DirectionalLight('#fff1d8', 2.6), new THREE.DirectionalLight('#bfe2ff', 1.1)];
  sun.position.set(4, 7, 5);
  back.position.set(-6, 3, -5);
  // What a neon tube throws on the boat, much overdone.
  const neon = new THREE.DirectionalLight('#000000', 4);
  neon.position.set(5, -1.5, 3);
  scene.add(sky, sun, back, neon);
  const camera = new THREE.PerspectiveCamera(26, W / H, 0.05, 200);
  // One boat for the pictures, another to turn: they would undress each other every frame.
  const boats: Partial<Record<'still' | 'live', Boat>> = {};
  const dressed = (who: 'still' | 'live', look: Look) => {
    const b = (boats[who] ??= buildBoat());
    b.wear(look);
    return b.root;
  };

  const v = new THREE.Vector3();
  /** Every point of what the camera sees of it, or enough of them. */
  function points(o: THREE.Object3D): THREE.Vector3[] {
    o.updateMatrixWorld(true);
    const all: THREE.Vector3[] = [];
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh) || !m.visible || !m.layers.test(camera.layers)) return;
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += p.count > 600 ? 5 : 1) all.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
    });
    return all;
  }
  /** From this side: what to look at, unless given, and how far off to have all of it in the picture. */
  function fit(all: THREE.Vector3[], yaw: number, pitch: number, at?: THREE.Vector3): { at: THREE.Vector3; d: number } {
    camera.rotation.set(-pitch, yaw, 0, 'YXZ');
    const [turn, tall] = [camera.quaternion.clone().invert(), Math.tan((camera.fov * Math.PI) / 360)];
    const b = new THREE.Box3();
    if (!at) for (const p of all) b.expandByPoint(v.copy(p).applyQuaternion(turn));
    const middle = at ? at.clone().applyQuaternion(turn) : b.getCenter(new THREE.Vector3());
    let d = 0;
    for (const p of all) {
      v.copy(p).applyQuaternion(turn).sub(middle);
      d = Math.max(d, v.z + Math.max(Math.abs(v.x) / (tall * camera.aspect), Math.abs(v.y) / tall));
    }
    return { at: middle.applyQuaternion(camera.quaternion), d: d * 1.08 };
  }
  const was = new THREE.Vector4();
  /** Take it: the corner of the game's canvas is painted over again in the same frame. */
  function snap(o: THREE.Object3D, to: HTMLCanvasElement, yaw: number, pitch: number, d: number, middle: THREE.Vector3, glow = ''): void {
    const screen = renderer.domElement;
    const [w, h] = [Math.min(to.width, screen.width), Math.min(to.height, screen.height)];
    camera.rotation.set(-pitch, yaw, 0, 'YXZ');
    camera.position.set(0, 0, d).applyQuaternion(camera.quaternion).add(middle);
    scene.background = glow ? night : day;
    [sky.intensity, sun.intensity, back.intensity] = glow ? [0.7, 0.4, 0] : [1.7, 2.6, 1.1];
    neon.color.set(glow || '#000000');
    scene.add(o);
    const k = renderer.getPixelRatio();
    renderer.getViewport(was);
    renderer.setViewport(0, 0, w / k, h / k);
    renderer.setScissor(0, 0, w / k, h / k);
    renderer.setScissorTest(true);
    renderer.render(scene, camera);
    renderer.setScissorTest(false);
    renderer.setViewport(was);
    o.removeFromParent();
    to.getContext('2d')!.drawImage(screen, 0, screen.height - h, w, h, 0, 0, to.width, to.height);
  }

  const kept = new Map<string, HTMLCanvasElement>();
  let queue: { shot: Shot; to: HTMLCanvasElement }[] = [];
  let live: { to: HTMLCanvasElement; look: Look; yaw: number; at: THREE.Vector3; far: number[]; aspect: number } | null = null;
  let ready: boolean | null = null;

  return {
    /** A picture for the page: blank now, there within a few frames. */
    picture(shot: Shot): HTMLCanvasElement {
      const to = document.createElement('canvas');
      [to.width, to.height] = [W, H];
      const old = kept.get(shot.key);
      if (old) to.getContext('2d')!.drawImage(old, 0, 0);
      else queue.push({ shot, to });
      return to;
    },
    /** Have a boat turn in this canvas for as long as it is on the page. Drag to turn it by hand. */
    turn(to: HTMLCanvasElement, look: Look): void {
      const yaw = live?.to === to ? live.yaw : 0.85;
      live = { to, look, yaw, at: new THREE.Vector3(), far: [], aspect: 0 };
      let from: { id: number; x: number } | null = null;
      to.onpointerdown = (e) => {
        from = { id: e.pointerId, x: e.clientX };
        to.setPointerCapture(e.pointerId);
      };
      to.onpointermove = (e) => {
        if (!from || from.id !== e.pointerId || !live) return;
        live.yaw -= (e.clientX - from.x) * 0.012;
        from.x = e.clientX;
      };
      to.onpointerup = to.onpointercancel = () => { from = null; };
    },
    /** Once a frame, before the river is drawn. */
    step(dt: number): void {
      queue = queue.filter((q) => q.to.isConnected);
      if (live && !live.to.checkVisibility?.() && !live.to.offsetWidth) live = null;
      if (!queue.length && !live) return;
      if (!ready) {
        if (ready === null) {
          // Its lights are not the river's, so neither are its shaders: have them made without stopping the game.
          ready = false;
          const b = dressed('still', { boat: 'plank', engine: 'outboard60', roof: 'none', wear: 1, style: { paint: {}, name: 'X', words: 'X', sticker: 'flames', ink: '#ffffff', neon: '#ffffff', props: ['banner'], drawing: '', marks: [], cloth: '#ffffff' } });
          scene.add(b);
          const done = () => { ready = true; };
          renderer.compileAsync(scene, camera).then(done, done);
          b.removeFromParent();
        }
        return;
      }
      if (live) {
        const { to } = live;
        const k = Math.min(devicePixelRatio, 2);
        const [w, h] = [Math.round(to.clientWidth * k), Math.round(to.clientHeight * k)];
        if (to.width !== w || to.height !== h) [to.width, to.height] = [w, h];
        if (!w || !h) return;
        const boat = dressed('live', live.look);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (live.aspect !== camera.aspect) {
          // How far off she fills the picture, from all round: the camera draws in and out as she turns.
          const all = points(boat);
          live.aspect = camera.aspect;
          live.at = new THREE.Box3().setFromPoints(all).getCenter(new THREE.Vector3());
          live.far = Array.from({ length: 24 }, (_, i) => fit(all, (i / 24) * Math.PI * 2, 0.3, live!.at).d);
        }
        if (!to.matches(':active') && !calm()) live.yaw += dt * 0.35;
        const k24 = ((((live.yaw / (Math.PI * 2)) % 1) + 1) % 1) * 24;
        const [a, c] = [live.far[Math.floor(k24) % 24], live.far[(Math.floor(k24) + 1) % 24]];
        snap(boat, to, live.yaw, 0.3, a + (c - a) * (k24 % 1), live.at);
      }
      const job = queue.shift();
      if (!job) return;
      const { shot, to } = job;
      const o = shot.look ? dressed('still', shot.look) : shot.model!();
      const [yaw, pitch] = [shot.yaw ?? 0.85, shot.pitch ?? 0.3];
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      const { at, d } = fit(points(o), yaw, pitch);
      snap(o, to, yaw, pitch, d, at, shot.glow);
      if (!shot.look) o.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        m.geometry.dispose();
        (m.material as THREE.MeshStandardMaterial).map?.dispose();
      });
      if (kept.size > 120) kept.clear();
      kept.set(shot.key, to);
    },
  };
}
