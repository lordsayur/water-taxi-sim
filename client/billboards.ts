import * as THREE from 'three';
import { BILLBOARDS, BOARD, boardPosts } from '../shared/islands';
import { DECK_Y } from '../shared/prefabs';
import type { HullKey } from '../shared/rig';
import { PORTAL } from './portal';
import { PAINT, Solid } from './solid';
import { lightAtNight } from './weather';

// Billboards along the river (shared/islands.ts has where): a picture on both faces, and a page to
// open on the phone when one is tapped.

export interface Ad {
  title: string;
  /** Twice as wide as high. */
  image: string;
  /** Shown by client/pane.ts, which says what may be in it. */
  html: string;
  /** A present, and the line to tap for it. Kept out of `html`, which is never trusted to do anything. */
  gift?: { line: string; boat: HullKey };
}
const NASI_KATOK: Ad = {
  title: 'Advertisement',
  image: './ad-nasi-katok.svg',
  html: `
    <img src="./ad-nasi-katok.svg" alt="Nasi katok: rice, fried chicken and sambal in brown paper, one dollar">
    <h2>Katok, katok! Who is hungry?</h2>
    <p>Hot rice, crispy fried chicken and sambal with a kick, wrapped in brown paper. Still one dollar.</p>
    <table>
      <tr><td>Nasi katok biasa</td><td><b>B$1.00</b></td></tr>
      <tr><td>Extra sambal</td><td><b>B$0.50</b></td></tr>
      <tr><td>Boatman's double chicken</td><td><b>B$2.00</b></td></tr>
    </table>
    <a href="https://www.google.com/search?q=nasi+katok">What is nasi katok?</a>
    <small>A sample advert. Warung Tok Tok Tok is made up.</small>`,
};

/** The maker's other work. Each links out, so neither goes up on a portal. */
const COOP: Ad = {
  title: 'Local Co-op Games',
  image: './ad-coop.webp',
  html: `
    <img src="./ad-coop.webp" alt="Local Co-op Games: Coin Clash, Ayam Rush, Panjat Kelapa, Tambang Rush and Kikik">
    <h2>One screen, everybody plays</h2>
    <p>Put it on a TV or laptop, scan the QR code, and your phone is the controller.</p>
    <ul>
      <li>Free, with no app to install</li>
      <li>Up to 8 players, free for all or in teams</li>
      <li><b>Coin Clash</b>: race for coins on stilts</li>
      <li><b>Ayam Rush</b>: catch the loose chickens</li>
      <li><b>Panjat Kelapa</b>: climb one palm together</li>
      <li><b>Tambang Rush</b>: run water taxis in Kampong Ayer</li>
      <li><b>Kikik</b>: fight with kites</li>
    </ul>
    <a href="https://lordsayur.github.io/local-coop-games/">Play with friends</a>`,
};
const WSB: Ad = {
  title: 'Waktu Sembahyang',
  image: './ad-wsb.webp',
  html: `
    <img src="./ad-wsb.webp" alt="Waktu Sembahyang: Brunei prayer times on a phone">
    <h2>Never miss a prayer</h2>
    <ul>
      <li>Today and the whole week at a glance</li>
      <li>Works offline</li>
      <li>Prayer reminders</li>
      <li>Share the day's times as a picture</li>
      <li>Mosques near you</li>
      <li>Important dates and fasting</li>
      <li>Tasbih and a Quran verse challenge</li>
    </ul>
    <a href="https://wsb.netlify.app">Open prayer times</a>
    <small>Free, at wsb.netlify.app</small>`,
};

/** What the maker of the game has to say to the players: change the words here. */
const MESSAGE: Ad = {
  title: 'Message from lordsayur',
  image: './ad-lordsayur.webp',
  html: `
    <img src="./ad-lordsayur.webp" alt="lordsayur, in a red cap and an orange shirt with a flower on it">
    <h2>Terima kasih semua</h2>`,
  gift: { line: 'nah hadiah dari aku 🎁', boat: 'hoverboard' },
};
// ponytail: every board shows the same one at a time; upgrade path is a table of them in Supabase.
const ADS: Ad[] = PORTAL
  ? [{ ...NASI_KATOK, html: NASI_KATOK.html.replace(/<a .*<\/a>/, '') }, MESSAGE]
  : [NASI_KATOK, COOP, WSB, MESSAGE];
/** Seconds each is up. */
const TURN = 10;

/** Put them up, the adverts taking turns. A ray at one near enough to have been meant
 * gives them all, the one that is up first and then as they follow. */
export function addBillboards(scene: THREE.Scene): { hit: (ray: THREE.Raycaster) => Ad[] | null } {
  const { width: w, height: h, foot } = BOARD;
  const maps = ADS.map(({ image }) => {
    const map = new THREE.Texture();
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    // Drawn on a canvas first: a phone's GPU will not always take an SVG as it is.
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [1024, 512];
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      map.image = c;
      map.needsUpdate = true;
    };
    img.src = image;
    return map;
  });
  const picture = lightAtNight(new THREE.MeshStandardMaterial({ map: maps[0], emissiveMap: maps[0], roughness: 0.7 }), 0xffffff, 0.75);
  let up = 0;
  setInterval(() => {
    up = (up + 1) % ADS.length;
    picture.map = picture.emissiveMap = maps[up];
  }, TURN * 1000);
  const s = new Solid();
  const lamp = new Solid();
  const faces: THREE.Mesh[] = [];
  const plane = new THREE.PlaneGeometry(w, h);
  for (const b of BILLBOARDS) {
    const [cos, sin] = [Math.cos(b.yaw), Math.sin(b.yaw)];
    const ground = b.land ? DECK_Y : 0;
    const y = ground + foot + h / 2;
    const at = (u: number, up: number, out: number): [number, number, number] => [b.x + u * cos + out * sin, up, b.z - u * sin + out * cos];
    const turn: [number, number, number] = [0, b.yaw, 0];
    for (const p of boardPosts(b)) {
      s.rod([p.x, b.land ? DECK_Y - 0.2 : -5, p.z], [p.x, y + h / 2 - 0.3, p.z], 0.42, 0.36, '#4b545b', 12);
      if (!b.land) s.rod([p.x, -5, p.z], [p.x, 0.9, p.z], p.r, p.r, '#a8a294', 14); // a concrete collar where boats knock
    }
    s.box(at(0, y, 0), [w + 0.7, h + 0.7, 1], '#2d353b', turn);
    s.box(at(0, y - h / 2 - 0.55, 0), [w + 0.4, 0.12, 2.6], '#6b747a', turn); // the painters' walk
    for (const side of [-1, 1]) {
      const face = new THREE.Mesh(plane, picture);
      face.position.set(...at(0, y, side * 0.52));
      face.rotation.y = b.yaw + (side < 0 ? Math.PI : 0);
      scene.add(face);
      faces.push(face);
      for (let i = -2; i <= 2; i++) {
        s.rod(at(i * w * 0.2, y + h / 2 + 0.2, 0), at(i * w * 0.2, y + h / 2 + 0.75, side * 1.5), 0.05, 0.05, '#2d353b', 6);
        lamp.box(at(i * w * 0.2, y + h / 2 + 0.7, side * 1.55), [0.8, 0.14, 0.3], '#fff3d6', turn);
      }
    }
  }
  scene.add(s.mesh(PAINT), lamp.mesh(lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), 0xffe2ad, 2.2)));
  // ponytail: a house standing in the way does not stop the tap; upgrade path is casting against the village too.
  return { hit: (ray) => (ray.intersectObjects(faces, false)[0]?.distance < 260 ? [...ADS.slice(up), ...ADS.slice(0, up)] : null) };
}
