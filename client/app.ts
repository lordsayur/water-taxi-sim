import { STEPS, deviceOf } from './keep';

// The game as an app: kept on the device by client/sw.js so it plays with no signal, put on the
// home screen from Backup on the phone, and turned sideways on a phone.

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}
const LANDSCAPE_KEY = 'water-taxi:landscape';
const el = (id: string) => document.getElementById(id)!;

const standalone = typeof window !== 'undefined' && (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true);
const device = typeof window === 'undefined' ? 'desktop' : deviceOf(navigator.userAgent, navigator.maxTouchPoints, standalone);
let offer: InstallPrompt | null = null;
/** Whether it is worth asking the player to install: not when they have, nor on a computer that cannot. */
export const installable = (): boolean => device !== 'app' && (device !== 'desktop' || !!offer);

/** Fill in how safe the progress is here, and how to install the game on this device. */
export async function paintInstall(): Promise<void> {
  const steps = offer ? [] : STEPS[device];
  el('keep-install').hidden = !offer;
  el('keep-steps').replaceChildren(...steps.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
  el('keep-how').hidden = !steps.length;
  const sure = device === 'app' || (await navigator.storage?.persisted?.().catch(() => false));
  el('keep-note').textContent = sure
    ? '✓ Your money and boats are saved on this device. Copy your progress now and then, in case you lose it or change phones.'
    : `⚠️ Your money and boats are kept only in this browser. Clearing its data deletes them${device === 'apple' ? ', and so can a week without playing' : ''}. Installing the game keeps them safer.`;
}

export function setUpApp(): void {
  // Ask the browser not to clear us out when space runs short. Firefox would put up a question, so there it waits for a tap.
  const persist = () => void navigator.storage?.persist?.().then(paintInstall, () => {});
  if (!/Firefox/.test(navigator.userAgent)) persist();

  const store = el('settings-offline');
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => { store.textContent = 'This browser cannot keep the game for offline play.'; });
    store.textContent = 'Saving the game for offline play…';
    void navigator.serviceWorker.ready.then(() => { store.textContent = '✓ Saved on this device: it plays without internet.'; });
  }

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // the button in Backup asks instead, not the browser over the game
    offer = e as InstallPrompt;
    void paintInstall();
  });
  addEventListener('appinstalled', () => {
    offer = null;
    void paintInstall();
  });
  el('keep-install').addEventListener('click', () => {
    void offer?.prompt();
    persist();
  });

  // Sideways. A browser only lets a page turn the screen when it fills it, and only answering a
  // tap; iPhones never do, so there the player is asked to turn the phone.
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  const toggle = el('settings-landscape');
  let wanted = localStorage.getItem(LANDSCAPE_KEY) !== '0';
  const paint = () => { toggle.textContent = `Turn sideways: ${wanted ? 'on' : 'off'}`; };
  const upright = matchMedia('(orientation: portrait)');
  async function turn(): Promise<void> {
    const orientation = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    try {
      if (!standalone && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await orientation!.lock!('landscape');
    } catch {
      if (!upright.matches) return;
      const note = el('turn');
      note.hidden = false;
      const away = () => { note.hidden = true; };
      upright.addEventListener('change', away, { once: true });
      setTimeout(away, 6000);
    }
  }
  toggle.hidden = !phone;
  paint();
  toggle.addEventListener('click', () => {
    wanted = !wanted;
    localStorage.setItem(LANDSCAPE_KEY, wanted ? '1' : '0');
    paint();
    if (wanted) return void turn();
    screen.orientation?.unlock?.();
    if (document.fullscreenElement) void document.exitFullscreen();
  });
  if (!phone) return;
  // The first tap that is not on a box to type in. Once: whoever leaves full screen meant to.
  const first = (e: PointerEvent) => {
    if ((e.target as Element).closest?.('input, #settings-landscape')) return;
    removeEventListener('pointerup', first, true);
    if (wanted) void turn();
  };
  addEventListener('pointerup', first, true);
}
