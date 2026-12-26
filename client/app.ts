import { STEPS, deviceOf } from './keep';
import { VERSION } from './news';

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

/** Whether the game runs from the home screen. */
export const installed = device === 'app';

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

/** A newer version than the one running is on this device, waiting for a reload. */
export let updateReady = false;
/** Whether the version kept by the worker is not the one this page is made of. */
async function outdated(): Promise<boolean> {
  const mine = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[rel="stylesheet"]')].map((e) => ('src' in e ? e.src : e.href));
  const [kept] = (await caches.keys()).filter((k) => k.startsWith('water-taxi-')).slice(-1);
  if (!kept) return false;
  const cache = await caches.open(kept);
  return (await Promise.all(mine.map((u) => cache.match(u, { ignoreVary: true })))).some((r) => !r);
}
/** Look for a new version when the game comes back into sight, and now and then: an installed app may stay open for days. */
const LOOK_EVERY = 30 * 60e3;
function watchForUpdates(reg: ServiceWorkerRegistration, onUpdate: () => void): void {
  let looked = Date.now();
  const look = () => {
    if (document.hidden || Date.now() - looked < 60e3) return;
    looked = Date.now();
    void reg.update().catch(() => {}); // no signal: another time
  };
  document.addEventListener('visibilitychange', look);
  setInterval(look, LOOK_EVERY);
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (updateReady || !(await outdated())) return;
    updateReady = true;
    paintUpdate();
    onUpdate();
  });
}
function paintUpdate(): void {
  document.body.classList.toggle('update', updateReady);
  el('settings-update').textContent = updateReady ? '✨ Update to the new version' : '🔄 Get the latest version';
  el('settings-version').textContent = `Version ${VERSION} (${/-([\w-]+)\.js/.exec(import.meta.url)?.[1] ?? 'in development'})`;
}
/** Throw away the kept copy of the game and fetch it all again. The player's progress is not in there. */
export async function forceUpdate(): Promise<void> {
  const button = el('settings-update') as HTMLButtonElement;
  const note = el('settings-version');
  button.disabled = true;
  note.textContent = 'Fetching the latest version…';
  try {
    // First make sure there is something to fetch it from: without a signal the kept copy is all there is.
    if (!(await fetch('./sw.js', { cache: 'no-store', signal: AbortSignal.timeout(8000) })).ok) throw new Error('no answer');
  } catch {
    button.disabled = false;
    note.textContent = 'No internet just now. The game you have still works: try again later.';
    return;
  }
  try {
    await (await navigator.serviceWorker?.getRegistration())?.unregister();
    if ('caches' in window) await Promise.all((await caches.keys()).filter((k) => k.startsWith('water-taxi-')).map((k) => caches.delete(k)));
    await fetch('./', { cache: 'reload' }); // past the browser's own copy of the page
  } catch { /* the reload asks for the newest page all the same */ }
  location.reload();
}

/** `onUpdate` is called once, when a new version is ready. */
export function setUpApp(onUpdate: () => void): void {
  paintUpdate();
  el('settings-update').addEventListener('click', () => void (updateReady ? location.reload() : forceUpdate()));
  // Ask the browser not to clear us out when space runs short. Firefox would put up a question, so there it waits for a tap.
  const persist = () => void navigator.storage?.persist?.().then(paintInstall, () => {});
  if (!/Firefox/.test(navigator.userAgent)) persist();

  const store = el('settings-offline');
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => watchForUpdates(reg, onUpdate), () => { store.textContent = 'This browser cannot keep the game for offline play.'; });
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
