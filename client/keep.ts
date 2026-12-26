import { readRig, type Rig } from '../shared/rig';

// Keeping a player's progress: it lives in this browser's storage, which can be cleared, and which an
// iPhone does not share with the app on its home screen. So: a code to carry it over by hand, and the
// way to install the game on whatever this is. client/main.ts does the saving itself.

export interface Save { name: string; money: number; rig: Rig; best: Record<string, number> }
const MARK = 'WT1.';

/** The progress as a line of text to paste somewhere else. */
export function packSave(s: Save): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  return MARK + btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
}
/** What a pasted code holds, with only what we know kept; null if it is not one, or not all of it. */
export function readSave(text: string): Save | null {
  const code = text.replace(/\s+/g, '');
  if (!code.startsWith(MARK) || code.length > 100000) return null;
  try {
    const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.slice(MARK.length)), (c) => c.charCodeAt(0)))) as Partial<Save> | null;
    if (!raw || typeof raw.money !== 'number' || !Number.isFinite(raw.money) || !raw.rig) return null;
    return {
      name: typeof raw.name === 'string' ? raw.name.replace(/\p{C}/gu, '').trim().slice(0, 16) : '',
      money: Math.round(raw.money),
      rig: readRig(raw.rig),
      best: Object.fromEntries(Object.entries(raw.best ?? {}).filter(([, s]) => typeof s === 'number' && s > 0 && Number.isFinite(s))),
    };
  } catch {
    return null;
  }
}

export type Device = 'app' | 'inside' | 'apple' | 'android' | 'desktop';
/** What the game is running on, as far as installing it goes. `inside` is a page opened within another app. */
export function deviceOf(agent: string, touchPoints: number, standalone: boolean): Device {
  if (standalone) return 'app';
  if (/FBAN|FBAV|Instagram|WhatsApp|Snapchat|TikTok|musical_ly|Line\/|; wv\)/.test(agent)) return 'inside';
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1)) return 'apple'; // an iPad says it is a Mac
  return /Android/.test(agent) ? 'android' : 'desktop';
}

const CARRY = ['Tap “Copy my progress” below.', 'Open the new Water Taxi icon, tap “Bring my progress over”, and paste.'];
/** What to do, step by step, where the browser gives us no button for it. */
export const STEPS: Record<Device, string[]> = {
  app: [],
  inside: ['Tap “Copy my progress” below.', 'Tap ⋯ or the share button, then “Open in browser”.', 'There, open Backup on the phone, paste your progress, and follow the steps to install.'],
  apple: [CARRY[0], 'Tap the browser’s Share button (a square with an arrow; it may be under ⋯).', 'Choose “Add to Home Screen”, then “Add”.', CARRY[1]],
  android: ['Tap the browser’s ⋮ menu.', 'Choose “Install app” or “Add to Home screen”.', 'Open the new Water Taxi icon. Your progress comes along.'],
  desktop: ['Chrome or Edge: click the install icon at the end of the address bar. Your progress comes along.', 'Safari on a Mac: copy your progress below, choose File, “Add to Dock”, then paste it in the new app.'],
};
