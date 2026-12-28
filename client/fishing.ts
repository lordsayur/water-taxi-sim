import * as THREE from 'three';
import { AREAS, CATCHES, FLIGHT, THROW, areaAt, bite, cast, fights, snatch, stepLine, strike, type Line, type LineEvent, type Thing } from '../shared/fishing';
import { wet } from '../shared/home';
import type { Person } from './people';
import { PAINT, Solid } from './solid';

// The rod in the player's hands: aiming and throwing, the float on the water, the bar that shows
// what the line bears. What bites, and who wins, is worked out in shared/fishing.ts.

interface Needs {
  scene: THREE.Scene;
  /** Who holds the rod. */
  who: Person;
  /** Height of the river. */
  surface: (x: number, z: number) => number;
  splash: (x: number, z: number, force: number) => void;
  /** How much more than a plain rod this one bears. */
  rod: () => number;
  sound: (what: 'click' | 'plop' | 'nibble' | 'bite' | 'snap' | 'win') => void;
  /** Something has been landed. */
  landed: (what: Thing, croc: boolean) => void;
}

const GRIP = new THREE.Vector3(0, 1.02, 0.42);
/** The rod's pieces, butt first, metres: each bends a little more than the one before. */
const PIECES = [0.75, 0.6, 0.5, 0.4];
const buzz = (ms: number | number[]) => { navigator.vibrate?.(ms); };

export function makeFishing({ scene, who, surface, splash, rod, sound, landed }: Needs) {
  const joints: THREE.Group[] = [];
  let parent: THREE.Object3D = who.root;
  PIECES.forEach((long, i) => {
    const g = new THREE.Group();
    if (i) g.position.z = PIECES[i - 1];
    const s = new Solid();
    const r = (k: number) => 0.0125 - 0.0026 * (i + k);
    if (!i) {
      s.rod([0, 0, -0.3], [0, 0, 0.12], 0.017, 0.016, '#2a2320', 10); // cork, and the reel below it
      s.rod([-0.035, -0.055, 0.02], [0.035, -0.055, 0.02], 0.042, 0.042, '#d9b23c', 16);
      s.rod([0, -0.02, 0.02], [0, 0, 0.02], 0.01, 0.01, '#23262b', 6);
      s.rod([0.035, -0.055, 0.02], [0.07, -0.055, 0.02], 0.006, 0.006, '#23262b', 6);
      s.rod([0.07, -0.09, 0.02], [0.07, -0.02, 0.02], 0.007, 0.007, '#e8e6e0', 6);
    }
    s.rod([0, 0, i ? 0 : 0.1], [0, 0, long], r(0), r(1), i % 2 ? '#a8382b' : '#2f5f8f', 7);
    s.add(new THREE.TorusGeometry(0.014 - i * 0.002, 0.002, 4, 10), '#c9ccd0', new THREE.Matrix4().setPosition(0, -0.012, long - 0.02));
    g.add(s.mesh());
    parent.add(g);
    joints.push(g);
    parent = g;
  });
  joints[0].position.copy(GRIP);
  const tip = new THREE.Object3D();
  tip.position.z = PIECES[PIECES.length - 1];
  parent.add(tip);

  const N = 16;
  const thread = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3)), new THREE.LineBasicMaterial({ color: '#f4f8fa', transparent: true, opacity: 0.8 }));
  thread.frustumCulled = false;
  const float = new Solid().ball([0, 0.05, 0], 0.075, '#f4f1e6', [1, 1, 1], 14).ball([0, 0.085, 0], 0.073, '#e23a24', [1, 0.8, 1], 14).rod([0, 0.12, 0], [0, 0.32, 0], 0.012, 0.008, '#e23a24', 6).mesh(PAINT);
  // Where a throw would come down.
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.85, depthWrite: false }));
  mark.renderOrder = 3;
  for (const o of [thread, float, mark]) {
    o.visible = false;
    scene.add(o);
  }
  joints[0].visible = false;

  const box = document.getElementById('fishing')!;
  const [button, bar, text] = ['fish-go', 'fish-bar', 'fish-text'].map((id) => document.getElementById(id)!);

  let on = false;
  let line: Line | null = null;
  /** Holding the throw back: seconds so far, or null. */
  let drawn: number | null = null;
  let [reel, lean, bend, dip, yaw, since, aside] = [false, 0, 0, 0, 0, 0, 0];
  /** What was last said, and until when it stays up. */
  let [said, stays] = ['', 0];
  const [from, at, end] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let clicks = 0;

  /** The power swings up and back for as long as it is held. */
  const power = () => (drawn === null ? 0 : 0.5 - 0.5 * Math.cos(Math.min(drawn, 1e3) * 2.4));
  const reach = (k: number) => THROW[0] + (THROW[1] - THROW[0]) * k;
  const tell = (what: string, seconds = 2.5) => {
    said = what;
    stays = since + seconds;
  };
  const wind = () => {
    line = null;
    drawn = null;
    reel = false;
  };

  function press(down: boolean): void {
    if (!on) return;
    if (!down) {
      reel = false;
      if (drawn === null) return;
      const far = reach(power());
      drawn = null;
      const [x, z] = [from.x + Math.sin(yaw) * far, from.z + Math.cos(yaw) * far];
      if (!wet(x, z)) return tell('That would land on dry ground. Turn to the water');
      line = cast(far, bite(areaAt(x, z)), rod());
      sound('click');
      return;
    }
    if (!line) {
      drawn ??= 0;
      return;
    }
    if (line.phase === 'fight') reel = true;
    else if (strike(line)) {
      reel = true;
      sound('click');
      buzz(60);
      tell('Hooked!', 1.2);
    } else if (line.phase === 'wait') {
      tell(line.t > line.bites - 1.8 ? 'Too soon! Wait until the float goes under' : 'Reeled in');
      wind();
    }
  }
  // The finger, or the space bar. Pointer events: a click would come only after the finger lifts.
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    press(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel'] as const) button.addEventListener(ev, () => press(false));
  button.addEventListener('contextmenu', (e) => e.preventDefault());

  const ENDS: Partial<Record<LineEvent, string>> = { missed: 'Too late: it took the bait and left', snapped: 'The line snapped! Let go of the button when the bar turns red', slipped: 'It got off the hook. Keep the line tight' };
  const pullOf = (l: Line) => (l.croc ? 1.4 : CATCHES[l.what.k].pull);
  function happened(e: LineEvent): void {
    if (e === 'plop') sound('plop'), splash(at.x, at.z, 2.2);
    if (e === 'nibble') sound('nibble'), (dip = 0.35), buzz(20);
    if (e === 'bite') sound('bite'), splash(at.x, at.z, 3), buzz([70, 50, 70]);
    if (e === 'run') splash(at.x, at.z, 2 + 4 * pullOf(line!)), buzz(35);
    if (ENDS[e]) {
      if (e === 'snapped') sound('snap'), buzz(150);
      tell(line?.croc ? 'Si Buaya got away with your fish! 🐊' : ENDS[e]!, 4);
      wind();
    }
    if (e === 'landed') {
      const { what, croc = false } = line!;
      splash(at.x, at.z, 3);
      sound('win');
      wind();
      landed(what, croc);
    }
  }

  /** What to do now, for the bar and the big button. */
  function show(): void {
    const l = line;
    let [doing, tip_, k, look] = ['Hold to cast', 'Drag to aim, hold the button, let go to throw', power(), ''];
    if (drawn !== null) [doing, tip_] = ['Let go!', `${Math.round(reach(power()))} m`];
    else if (l?.phase === 'out' || l?.phase === 'wait') [doing, tip_, k] = ['Reel in', dip > 0 ? 'A nibble… not yet' : 'Wait until the float goes under', 0];
    else if (l?.phase === 'bite') [doing, tip_, k, look] = ['PULL!', 'A bite! Press now', 1, 'bite'];
    else if (l) {
      k = Math.min(1, l.tension);
      look = l.tension > 0.88 ? 'tight' : fights(l) && l.tension < 0.22 ? 'slack' : 'good';
      doing = reel ? 'Reeling' : 'Hold to reel';
      const pull = l.runs ? `${l.runs < 0 ? '👉 It runs left: lean right' : '👈 It runs right: lean left'}` : fights(l) ? 'It is resting: reel it in' : 'Heavy, and it does not fight…';
      tip_ = look === 'tight' ? '⚠️ Too tight: let go of the button' : pull;
      if (l.croc) tip_ = `🐊 ${tip_}`;
      tip_ += ` · ${Math.max(1, Math.round(l.far))} m`;
    }
    if (since < stays && (!l || (l.phase === 'fight' && look === 'good')) && drawn === null) tip_ = said;
    if (text.textContent !== tip_) text.textContent = tip_;
    if (button.dataset.doing !== doing) {
      button.dataset.doing = doing;
      button.lastElementChild!.textContent = doing;
    }
    bar.style.scale = `${k.toFixed(3)} 1`;
    if (box.dataset.look !== look) box.dataset.look = look;
  }

  return {
    get on() { return on; },
    line: () => line,
    /** Where the hook is, with a fish on it for the crocodile to come for, or with him on it. */
    fish: (): [number, number] | null => (line?.phase === 'fight' && fights(line) && (line.croc || line.t > 2) ? [at.x, at.z] : null),
    snatched(): void {
      if (line?.phase !== 'fight') return;
      snatch(line);
      splash(at.x, at.z, 8);
      sound('bite');
      buzz([90, 40, 160]);
      tell('Si Buaya has your fish! Pull! 🐊', 2);
    },
    press,
    start(): void {
      if (on) return;
      on = true;
      since = stays = bend = 0;
      wind();
    },
    stop(): void {
      if (!on) return;
      on = false;
      wind();
      for (const o of [thread, float, mark, joints[0]]) o.visible = false;
      who.stride(null);
    },
    /** Once a frame, with the holder already standing at `feet` and turned to `facing`. */
    step(dt: number, facing: number, leaning: number, eyes: boolean): void {
      if (!on) return;
      since += dt;
      dip = Math.max(0, dip - dt);
      if (drawn !== null) drawn += dt;
      lean += (leaning - lean) * (1 - Math.exp(-dt * 9));
      if (!line) yaw = facing;
      from.copy(who.root.position);
      const [ax, az] = [Math.sin(yaw), Math.cos(yaw)];
      const l = line;
      if (l) {
        const e = stepLine(l, { lean, reel }, dt);
        at.set(from.x + ax * l.far - az * l.side, 0, from.z + az * l.far + ax * l.side);
        if (e) happened(e);
      }
      const now = line;
      const pull = now?.phase === 'fight' ? Math.min(1.1, now.tension) : 0;
      bend += (pull - bend) * (1 - Math.exp(-dt * 10));
      who.hold(lean, drawn === null ? pull * 0.6 : power());
      // Up and back for the throw, down after it; bowed by whatever pulls.
      const lift = drawn !== null ? 0.5 + 1.3 * power() : now?.phase === 'out' ? 0.15 : 0.55 + 0.25 * bend;
      joints[0].visible = true;
      // Held to one side while it waits, so as not to stand in front of the float.
      aside += ((now && now.phase !== 'fight' ? 0.42 : eyes ? 0.12 : 0) - aside) * (1 - Math.exp(-dt * 5));
      joints[0].rotation.set(-lift, -aside - lean * 0.75, 0, 'YXZ');
      const side = now?.phase === 'fight' ? lean * 0.75 - Math.atan2(now.side, now.far) : 0;
      joints.slice(1).forEach((j, i) => j.rotation.set(bend * 0.17 * (i + 1.4), Math.max(-0.6, Math.min(0.6, side)) * bend * 0.4, 0));
      who.root.updateMatrixWorld(true);
      tip.getWorldPosition(end);

      mark.visible = drawn !== null;
      if (mark.visible) {
        const far = reach(power());
        mark.position.set(from.x + ax * far, 0, from.z + az * far);
        mark.position.y = surface(mark.position.x, mark.position.z) + 0.12;
        (mark.material as THREE.MeshBasicMaterial).color.set(wet(mark.position.x, mark.position.z) ? '#ffd24a' : '#ff5a4a');
      }
      thread.visible = float.visible = !!now;
      if (now) {
        at.set(from.x + ax * now.far - az * now.side, 0, from.z + az * now.far + ax * now.side);
        const y = surface(at.x, at.z);
        if (now.phase === 'out') {
          const k = now.t / FLIGHT;
          at.lerpVectors(end, at.setY(y), k).y += Math.sin(k * Math.PI) * 2.6;
        } else at.y = y + (now.phase === 'bite' ? -0.3 + 0.1 * Math.sin(now.t * 26) : now.phase === 'fight' ? -0.12 : dip > 0 ? -0.14 : 0);
        float.position.copy(at);
        float.scale.setScalar(1 + now.far * 0.11); // large enough to watch from here
        float.rotation.z = now.phase === 'fight' ? 0.6 : 0;
        const sag = now.phase === 'fight' ? Math.max(0, 0.35 - now.tension) * 2.2 : now.phase === 'out' ? 0.3 : 0.75;
        const p = thread.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i <= N; i++) {
          const k = i / N;
          p.setXYZ(i, end.x + (at.x - end.x) * k, Math.max(end.y + (at.y + 0.1 - end.y) * k - sag * Math.sin(k * Math.PI), k > 0.02 ? y + 0.02 : -9), end.z + (at.z - end.z) * k);
        }
        p.needsUpdate = true;
        if (now.phase === 'fight') {
          if (now.runs && Math.random() < dt * 5 * pullOf(now)) splash(at.x, at.z, 1.5);
          // The reel ticks: in when wound, out when it runs.
          clicks += dt * (reel ? 14 : now.runs ? 20 : 0);
          if (clicks > 1) clicks = 0, sound('click');
        }
      }
      show();
    },
    place: () => AREAS[areaAt(from.x + Math.sin(yaw) * 10, from.z + Math.cos(yaw) * 10)],
  };
}
