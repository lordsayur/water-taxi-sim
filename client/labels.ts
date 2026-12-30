import * as THREE from 'three';

// Writing that floats over the river: comic bubbles for customers calling a boat, and plates
// that name a race start or a sight. Each text is drawn once and kept.

type Look = 'bubble' | 'race' | 'sight';
const H = 128;
const cache = new Map<string, { map: THREE.CanvasTexture; ratio: number }>();

function draw(text: string, look: Look): { map: THREE.CanvasTexture; ratio: number } {
  const key = `${look}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  const x = c.getContext('2d')!;
  const font = look === 'bubble' ? "800 46px 'Comic Sans MS', 'Comic Neue', 'Chalkboard SE', system-ui, sans-serif" : '700 42px system-ui, sans-serif';
  x.font = font;
  const w = Math.ceil(x.measureText(text).width) + (look === 'race' ? 118 : 60);
  [c.width, c.height] = [w, H];
  x.font = font; // resizing a canvas forgets it
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  if (look === 'bubble') {
    // One outline, so the tail grows out of the bubble.
    const [l, r, t, b, k] = [5, w - 5, 5, 92, 34];
    x.beginPath();
    x.moveTo(l + k, t);
    x.arcTo(r, t, r, b, k);
    x.arcTo(r, b, l, b, k);
    x.lineTo(w / 2 + 22, b);
    x.lineTo(w / 2 - 6, H - 5);
    x.lineTo(w / 2 - 8, b);
    x.arcTo(l, b, l, t, k);
    x.arcTo(l, t, r, t, k);
    x.closePath();
    x.fillStyle = '#ffffff';
    x.fill();
    x.lineWidth = 7;
    x.lineJoin = 'round';
    x.strokeStyle = '#14181d';
    x.stroke();
    x.fillStyle = '#14181d';
    x.fillText(text, w / 2, 51);
  } else {
    x.fillStyle = look === 'race' ? '#e0531f' : '#137f76';
    x.beginPath();
    x.roundRect(3, 14, w - 6, 86, 16);
    x.fill();
    x.lineWidth = 5;
    x.strokeStyle = '#ffffff';
    x.stroke();
    x.beginPath();
    x.moveTo(w / 2 - 14, 101);
    x.lineTo(w / 2 + 14, 101);
    x.lineTo(w / 2, H - 4);
    x.fillStyle = '#ffffff';
    x.fill();
    if (look === 'race') {
      // Chequers at both ends.
      for (const e of [14, w - 46]) for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) {
        x.fillStyle = (i + j) % 2 ? '#14181d' : '#ffffff';
        x.fillRect(e + i * 16, 25 + j * 16, 16, 16);
      }
    }
    x.fillStyle = '#ffffff';
    x.fillText(text, w / 2, 58);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const made = { map, ratio: w / H };
  cache.set(key, made);
  return made;
}

export interface Label {
  text: string;
  look: Look;
  x: number;
  /** What it points at: the tip of the tail. */
  y: number;
  z: number;
  /** 0 to 1, for popping in. */
  size?: number;
  /** Aboard, close to the camera: it may be small. */
  near?: boolean;
}

/** Keeps a pool of labels; call with the ones wanted now. They hold their size on screen from
 * afar, so they can be read across the river, and none is wider than most of it: `across` is the width of the view a metre away. */
export function makeLabels(scene: THREE.Scene): (list: Label[], eye: THREE.Vector3, across: number) => void {
  const pool: THREE.Sprite[] = [];
  return (list, eye, across) => {
    while (pool.length < list.length) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
      s.center.set(0.5, 0);
      s.renderOrder = 4;
      scene.add(s);
      pool.push(s);
    }
    pool.forEach((s, i) => {
      const l = list[i];
      s.visible = !!l;
      if (!l) return;
      const { map, ratio } = draw(l.text, l.look);
      if (s.material.map !== map) {
        s.material.map = map;
        s.material.needsUpdate = true;
      }
      s.position.set(l.x, l.y, l.z);
      const d = s.position.distanceTo(eye);
      const h = Math.min(Math.max(l.near ? 0.16 : 1, d * (l.near ? 0.115 : l.look === 'bubble' ? 0.062 : 0.07)), (0.72 * d * across) / ratio) * (l.size ?? 1);
      s.scale.set(h * ratio, h, 1);
    });
  };
}
