// The game as an app: kept on the device by client/sw.js so it plays with no signal, put on the
// home screen from Settings, and turned sideways on a phone.

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}
const LANDSCAPE_KEY = 'water-taxi:landscape';
const el = (id: string) => document.getElementById(id)!;

export function setUpApp(): void {
  const store = el('settings-offline');
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => { store.textContent = 'This browser cannot keep the game for offline play.'; });
    store.textContent = 'Saving the game for offline play…';
    void navigator.serviceWorker.ready.then(() => { store.textContent = '✓ Saved on this device: it plays without internet.'; });
  }

  const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const install = el('settings-install');
  let offer: InstallPrompt | null = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // the button in Settings asks instead, not the browser over the game
    offer = e as InstallPrompt;
    install.hidden = false;
  });
  addEventListener('appinstalled', () => { install.hidden = true; });
  install.addEventListener('click', () => {
    if (offer) void offer.prompt();
    else install.textContent = 'In Safari: Share, then Add to Home Screen';
  });
  if (apple && !standalone) install.hidden = false;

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
