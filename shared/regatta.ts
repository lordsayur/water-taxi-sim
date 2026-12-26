// Racing the regatta boat: nobody opens a throttle, the crew paddle to a drum. The player strikes
// each stroke on the beat; the better the timing, the more they pull as one. A quicker drum pulls
// harder and tires them. Pure; the drum, the ring and the buttons are in client/main.ts.

export type Call = 'perfect' | 'good' | 'early' | 'late' | 'missed';
/** Seconds between beats, the push at full unison, and the breath it costs (or gives back) a second. */
export const PACES = [
  { name: 'Steady', beat: 1.15, push: 0.7, tires: -0.03 },
  { name: 'Race', beat: 0.92, push: 0.85, tires: 0.012 },
  { name: 'Sprint', beat: 0.7, push: 1, tires: 0.075 },
] as const;
/** What each stroke does to the unison, and how far off the beat, seconds, still counts as it. */
const WORTH: Record<Call, number> = { perfect: 0.13, good: 0.05, early: -0.08, late: -0.08, missed: -0.14 };
const [PERFECT, GOOD] = [0.075, 0.15];

export interface Crew {
  pace: number;
  /** Beats of the drum so far; whole numbers are the beats. */
  phase: number;
  /** The beat now nearest has had its stroke. */
  struck: boolean;
  /** How far they pull as one, 0 to 1. */
  unison: number;
  /** Breath left, 0 to 1. */
  breath: number;
  call: Call | null;
  /** Strokes pulled, for whoever draws the last call. */
  strokes: number;
}
export const newCrew = (): Crew => ({ pace: 1, phase: 0.5, struck: false, unison: 0.5, breath: 1, call: null, strokes: 0 });

function judge(c: Crew, call: Call): Call {
  c.call = call;
  c.strokes++;
  c.unison = Math.max(0, Math.min(1, c.unison + WORTH[call]));
  return call;
}
/** The drum goes on. True when it beats. */
export function stepCrew(c: Crew, dt: number): boolean {
  const { beat, tires } = PACES[c.pace];
  const was = c.phase;
  c.phase += dt / beat;
  c.breath = Math.max(0, Math.min(1, c.breath - tires * dt));
  if (Math.round(c.phase) !== Math.round(was)) { // half way to the next: too late for the last
    if (!c.struck && was > 0.5) judge(c, 'missed');
    c.struck = false;
  }
  return Math.floor(c.phase) !== Math.floor(was);
}
/** Seconds past the nearest beat; negative before it. */
export const offBeat = (c: Crew): number => (c.phase - Math.round(c.phase)) * PACES[c.pace].beat;
/** The player calls the stroke. A second one on the same beat only muddles them. */
export function strike(c: Crew): Call {
  const off = offBeat(c);
  const call = c.struck ? 'early' : Math.abs(off) <= PERFECT ? 'perfect' : Math.abs(off) <= GOOD ? 'good' : off < 0 ? 'early' : 'late';
  c.struck = true;
  return judge(c, call);
}
/** The throttle all that is worth. Out of breath they hardly pull. */
export const pull = (c: Crew): number => PACES[c.pace].push * (0.4 + 0.6 * c.unison) * (c.breath > 0 ? 1 : 0.6);

/** An AI drummer: `skill` is how near the beat, `left` the metres still to go. */
export function drum(c: Crew, skill: number, left: number, dt: number): number {
  stepCrew(c, dt);
  c.pace = c.breath > 0 && left < (c.breath / PACES[2].tires) * 6 ? 2 : c.breath < 0.15 ? 0 : 1;
  const n = Math.round(c.phase);
  if (!c.struck && offBeat(c) >= (1 - skill) * Math.sin(n * 2.4 + skill * 50)) strike(c);
  return pull(c);
}
