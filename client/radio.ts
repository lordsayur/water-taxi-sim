// The speaker on the platform, and the horn. Both are synthesised, so there is nothing to
// download and nobody's song to pay for.

interface Tune {
  name: string;
  /** Sixteenth notes a minute, over four. */
  bpm: number;
  /** Hertz of the note written 0. */
  root: number;
  wave: OscillatorType;
  /** One character a sixteenth: 0-9 then a-z are semitones up from the root, `.` is a rest. */
  lead: string;
  bass: string;
  /** k is the big drum, t the small one, s the shaker. */
  drums: string;
}
export const TUNES: Tune[] = [
  {
    name: 'Joget Sungai', bpm: 112, root: 293.66, wave: 'triangle',
    lead: '7..79.7.5.4.2...4..45.4.2.0.2...7..79.c.b.9.7...5.4.2.4.0.......',
    bass: '0..0..7.0..0..7.5..5..7.0..0..7.0..0..7.5..5..7.7..7..b.0..7..0.',
    drums: 'k.st.sk.k.st.stsk.st.sk.k.st.sttk.st.sk.k.st.stsk.st.sk.k.sttttt',
  },
  {
    name: 'Malam di Kampong', bpm: 74, root: 220, wave: 'sine',
    lead: 'c...a.8.7.......5.7.8.7.5.3.....c...f.c.a...8.7.8.a.7.5.7.......',
    bass: '0.....0.7.....7.5.....5.0.....0.8.....8.3.....3.7.....7.0...7...',
    drums: 'k...s...t...s...k..ks...t...s.s.k...s...t...s...k..ks...t...ss..',
  },
  {
    name: 'Perahu Laju', bpm: 134, root: 261.63, wave: 'square',
    lead: '0.0.3.0.5.0.3.0.7.7.a.7.5.3.0...0.0.3.0.5.0.3.0.a.c.a.7.5.3.0...',
    bass: '0.0.0.0.0.0.0.0.5.5.5.5.3.3.3.3.0.0.0.0.0.0.0.0.a.a.a.a.7.7.5.3.',
    drums: 'k.s.t.s.k.sks.t.k.s.t.s.k.sks.tsk.s.t.s.k.sks.t.k.s.t.s.ktstktst',
  },
];

let noise: AudioBuffer | null = null;
function hiss(ctx: AudioContext): AudioBufferSourceNode {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = ctx.createBufferSource();
  n.buffer = noise;
  return n;
}

/** A sound that starts at `at` and dies away over `len` seconds. */
function strike(ctx: AudioContext, out: AudioNode, src: AudioScheduledSourceNode, at: number, len: number, loud: number): void {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(loud, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(g).connect(out);
  src.start(at);
  src.stop(at + len + 0.02);
}
function note(ctx: AudioContext, wave: OscillatorType, hz: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = wave;
  o.frequency.value = hz;
  return o;
}

/** A radio. Call `play` every frame with the tune wanted, or null for silence. */
export function makeRadio(ctx: AudioContext): { play: (tune: Tune | null) => void } {
  // A small speaker in a cabinet: no deep bass, no fine treble.
  const box = ctx.createBiquadFilter();
  box.type = 'lowpass';
  box.frequency.value = 3200;
  const volume = ctx.createGain();
  volume.gain.value = 0.16;
  box.connect(volume).connect(ctx.destination);
  let [on, step, next]: [Tune | null, number, number] = [null, 0, 0];
  const pitch = (c: string, root: number) => root * 2 ** (parseInt(c, 36) / 12);
  return {
    play(tune) {
      if (tune !== on) [on, step, next] = [tune, 0, ctx.currentTime + 0.05];
      volume.gain.setTargetAtTime(tune ? 0.16 : 0, ctx.currentTime, 0.05);
      if (!tune) return;
      if (next < ctx.currentTime) next = ctx.currentTime + 0.02; // the frames stopped coming for a while
      for (const beat = 60 / tune.bpm / 4; next < ctx.currentTime + 0.2; next += beat, step++) {
        const at = (s: string) => s[step % s.length];
        const [l, b, d] = [at(tune.lead), at(tune.bass), at(tune.drums)];
        if (l !== '.') strike(ctx, box, note(ctx, tune.wave, pitch(l, tune.root)), next, beat * 3.2, tune.wave === 'square' ? 0.16 : 0.42);
        if (b !== '.') strike(ctx, box, note(ctx, 'triangle', pitch(b, tune.root / 4)), next, beat * 2.6, 0.6);
        if (d === 'k') {
          const o = note(ctx, 'sine', 130);
          o.frequency.exponentialRampToValueAtTime(48, next + 0.12);
          strike(ctx, box, o, next, 0.16, 0.8);
        } else if (d === 't') strike(ctx, box, note(ctx, 'triangle', 340), next, 0.08, 0.4);
        else if (d === 's') strike(ctx, box, hiss(ctx), next, 0.04, 0.14);
      }
    },
  };
}

/** The police siren; the assistance launch has only her lights. Call `play` every frame with how loud, 0 (off) to 1: it wails for a while, then
 * yelps for a while, through the small hard horn on her roof, and comes back off the far bank. */
export function makeSiren(ctx: AudioContext): { play: (loud: number) => void } {
  const [voice, twin] = [note(ctx, 'sawtooth', 960), note(ctx, 'square', 960)];
  twin.detune.value = 9;
  // The tone rides up and down on a slow or a fast wave.
  const [sway, reach] = [note(ctx, 'triangle', 0.25), ctx.createGain()];
  reach.gain.value = 420;
  sway.connect(reach);
  const [horn, air, volume, echo, far] = [ctx.createBiquadFilter(), ctx.createBiquadFilter(), ctx.createGain(), ctx.createDelay(1), ctx.createGain()];
  Object.assign(horn, { type: 'bandpass' });
  horn.frequency.value = 1500;
  horn.Q.value = 0.9;
  air.type = 'lowpass';
  air.frequency.value = 3400;
  volume.gain.value = 0;
  echo.delayTime.value = 0.34;
  far.gain.value = 0.22;
  for (const o of [voice, twin]) {
    reach.connect(o.frequency);
    o.connect(horn);
    o.start();
  }
  sway.start();
  horn.connect(air).connect(volume).connect(ctx.destination);
  volume.connect(echo).connect(far).connect(ctx.destination);
  let since: number | null = null;
  return {
    play(loud) {
      const now = ctx.currentTime;
      since = loud > 0 ? since ?? now : null;
      volume.gain.setTargetAtTime(loud * 0.15, now, 0.05);
      if (since === null) return;
      const yelp = (now - since) % 12 > 8;
      sway.frequency.setTargetAtTime(yelp ? 3.2 : 0.25, now, 0.02);
    },
  };
}

/** Two trumpets on the bow. */
export function honk(ctx: AudioContext): void {
  const [f, g, now] = [ctx.createBiquadFilter(), ctx.createGain(), ctx.currentTime];
  f.type = 'lowpass';
  f.frequency.value = 1500;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(0.2, now + 0.03);
  g.gain.setValueAtTime(0.2, now + 0.5);
  g.gain.linearRampToValueAtTime(0, now + 0.62);
  f.connect(g).connect(ctx.destination);
  for (const hz of [277, 349, 554]) {
    const o = note(ctx, 'sawtooth', hz);
    o.connect(f);
    o.start(now);
    o.stop(now + 0.65);
  }
}

/** A firework going off `wait` seconds from now: a thump, its rumble, and for some a crackle after it. */
export function boom(ctx: AudioContext, wait: number, loud: number, crackle: boolean): void {
  const [at, low, high] = [ctx.currentTime + wait, ctx.createBiquadFilter(), ctx.createBiquadFilter()];
  low.type = 'lowpass';
  low.frequency.value = 420;
  high.type = 'highpass';
  high.frequency.value = 2400;
  for (const f of [low, high]) f.connect(ctx.destination);
  const thump = note(ctx, 'sine', 95);
  thump.frequency.setValueAtTime(95, at);
  thump.frequency.exponentialRampToValueAtTime(32, at + 0.3);
  strike(ctx, low, thump, at, 0.5, 0.45 * loud);
  const rumble = hiss(ctx);
  rumble.loop = true;
  strike(ctx, low, rumble, at, 1.5, 0.4 * loud);
  if (crackle) for (let i = 0; i < 16; i++) strike(ctx, high, hiss(ctx), at + 1.4 + Math.random() * 0.7, 0.04, 0.12 * loud);
}
