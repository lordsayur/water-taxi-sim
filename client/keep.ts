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

/** One step of installing. `carry` steps only matter to someone with progress to bring along; `act` puts a button in the step. */
export interface Step { text: string; more?: string; art?: string; act?: 'copy' | 'link'; carry?: true }

// What to look for on the screen, drawn. Our own markup, never a player's.
const SHARE = '<svg viewBox="0 0 24 24"><path d="M12 15V3M8 6.5 12 2.8l4 3.7M8 10H5.5v11h13V10H16"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
const row = (label: string, icon: string, on = false) => `<span class="row${on ? ' on' : ''}">${label}<em>${icon}</em></span>`;
const bar = (...keys: string[]) => `<span class="bar"><span>🔒 Water Taxi</span>${keys.join('')}</span>`;
const key = (icon: string) => `<em class="on">${icon}</em>`;
const ICON = '<span class="app"><img src="./icon-192.png" alt="">Water Taxi</span>';

const COPY: Step = { text: 'Copy your progress', more: 'On an iPhone the new app starts empty. This takes your money and boats along.', act: 'copy', carry: true };
const PASTE: Step = { text: 'Bring your progress in', more: 'In the new app tap “Bring my progress over”, then “Paste”, then “Replace”.', art: '<span class="btn">📥 Bring my progress over</span>', carry: true };
const OPEN: Step = { text: 'Always play from this icon', more: 'Your home screen has it now.', art: ICON };
/** What to do, step by step, where the browser gives us no button for it. */
export const STEPS: Record<Device, Step[]> = {
  app: [],
  inside: [
    { ...COPY, more: 'You are inside another app, which keeps its own copy of your game. Take it along.' },
    { text: 'Open the game in Safari or Chrome', more: 'Tap ⋯ or ⋮ here and choose “Open in browser”. Or copy the link and paste it there.', art: bar(key('⋯')), act: 'link' },
    { text: 'There, open 📲 Install on the phone', more: 'It shows the steps for your phone.', art: '<span class="app"><i>📲</i>Install</span>' },
  ],
  apple: [
    COPY,
    { text: 'Tap Share', more: 'It is in the bar with the web address. Cannot see it? Tap ⋯ first.', art: bar(key('⋯'), key(SHARE)) },
    { text: 'Tap “Add to Home Screen”', more: 'Scroll down the list to find it, or tap “View More”.', art: row('Add Bookmark', '☆') + row('Add to Home Screen', PLUS, true) },
    { text: 'Tap “Add”', more: 'If it shows “Open as Web App”, leave that on.', art: row('Open as Web App', '<u></u>') + '<span class="btn">Add</span>' },
    OPEN,
    PASTE,
  ],
  android: [
    { text: 'Tap the menu', more: '⋮ at the top right in Chrome. In Samsung Internet, ☰ at the bottom.', art: bar(key('⋮')) },
    { text: 'Tap “Add to Home screen” or “Install app”', more: 'If it then asks, choose “Install”.', art: row('Bookmarks', '☆') + row('Add to Home screen', PLUS, true) },
    { ...OPEN, more: 'Your money and boats come along by themselves.' },
  ],
  desktop: [
    { text: 'Chrome or Edge: click the install icon', more: 'It is at the right end of the address bar. Your progress comes along by itself.', art: bar(key('<svg viewBox="0 0 24 24"><path d="M12 4v9M8.5 9.5 12 13l3.5-3.5M20 13v6H4V5h4"/></svg>')) },
    { text: 'Safari on a Mac: File, then “Add to Dock”', more: 'Copy your progress first, and paste it in the new app.', art: row('Add to Dock…', PLUS, true), act: 'copy' },
  ],
};
/** The steps for a device, without the ones about progress for someone who has none yet. */
export const stepsFor = (device: Device, carry: boolean): Step[] => STEPS[device].filter((s) => carry || !s.carry);
