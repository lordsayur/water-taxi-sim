import type { Meta, StoryObj } from '@storybook/html';
import { worldDocks } from '../shared/city';
import type { Customer } from '../shared/game';
import { SERVICES, garage } from '../shared/harbour';
import { BILLBOARDS } from '../shared/islands';
import type { ShowKind } from '../shared/shows';
import type { WeatherKey } from '../shared/sky';
import { INSTALL_ID, VERSION } from './news';

// One story per feature, for trying it at once: the real game, served beside this Storybook by the dev
// server (server/index.ts), put in the situation. `?story` gives it a memory of its own (vite.config.ts),
// so nobody's saved game is touched. The page has to come from the dev server: /storybook/.

/** What a story uses of the game's own test handle, `__taxi` in main.ts. */
interface Taxi {
  game: { waiting: Customer[]; aboard: Customer[] };
  traffic: { taxis: { earned: number }[] };
  ashore(): { w: { u: number; v: number }; yaw: number } | null;
  askShow(kind: ShowKind): void;
  fastForward(sec: number): void;
  moor(): void;
  pickHour(h: number): void;
  teleport(x: number, z: number, yaw: number, view?: { yaw?: number }): void;
  weather(k: WeatherKey): void;
}

const docks = worldDocks();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The game with `saved` as its settings; `set` puts it in the situation once it runs. */
const play = (tip: string, set: (taxi: Taxi) => void, saved: Record<string, string> = {}): Story => ({
  render: () => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;background:#0b2233';
    const memory = new URLSearchParams({ story: '', 'water-taxi:name': 'Tester', 'water-taxi:career': '{"money":5000,"rig":{"vests":4}}', 'water-taxi:read': JSON.stringify([INSTALL_ID, `release-${VERSION}`]), ...saved });
    host.innerHTML = '<iframe title="The game" allow="autoplay; fullscreen" style="border:0;width:100%;height:100%"></iframe>'
      + '<p role="status" style="position:absolute;inset:auto 0 0;margin:0 auto 12px;width:fit-content;max-width:80%;padding:8px 14px;border-radius:12px;background:#0b2233e6;color:#fff;font:600 15px/1.4 system-ui;text-align:center;pointer-events:none;transition:opacity .6s">Loading…</p>';
    const [frame, note] = [host.querySelector('iframe')!, host.querySelector('p')!];
    frame.src = `/?${memory}`;
    void (async () => {
      const taxi = () => (frame.contentWindow as unknown as { __taxi?: Taxi } | null)?.__taxi;
      for (let i = 0; !taxi(); i++) {
        if (i > 300) return void (note.textContent = 'The game did not start: open this Storybook from the dev server, at /storybook/');
        await wait(200);
      }
      await wait(1500);
      if (!frame.isConnected) return;
      frame.contentDocument!.getElementById('name-go')?.click();
      taxi()!.pickHour(11);
      taxi()!.weather('clear');
      set(taxi()!);
      note.textContent = tip;
      await wait(9000);
      note.style.opacity = '0';
    })();
    return host;
  },
});

const meta: Meta = { title: 'Features', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;

/** Three customers who never tire of waiting at some village stairs, one of them a visitor, and the boat `off` metres out, `askew` radians from straight in. */
function atStairs(taxi: Taxi, off: number, askew = 0): Customer[] {
  const from = docks.findIndex((d) => !d.land);
  const d = docks[from];
  const people = [1, 2, 3].map((i): Customer => ({ ...taxi.game.waiting[0], from, to: from + i, id: 90000 + i, tourist: i === 3, first: false, cashless: false, waitSince: 1e9 }));
  taxi.game.waiting = taxi.game.waiting.filter((c) => c.from !== from).concat(people);
  taxi.teleport(d.pos[0] + Math.sin(d.yaw) * off, d.pos[2] + Math.cos(d.yaw) * off, d.yaw + Math.PI + askew);
  return people;
}

export const DroneShow: Story = play('Each picture faces you, then turns to show its sides', (taxi) => taxi.askShow('drones'));
export const Fireworks: Story = play('Bursts near and far', (taxi) => taxi.askShow('fireworks'));
export const Gossip: Story = play('Wait: someone aboard passes on news about every 20 seconds', (taxi) => {
  taxi.fastForward(15); // they start talking after 20 s
  taxi.traffic.taxis.forEach((x, i) => { x.earned = 1000 * (i + 1); });
  taxi.game.aboard = atStairs(taxi, 22).map((c, seat) => ({ ...c, id: c.id + 10, phase: 'aboard', seat }));
});
export const ArcadeMode: Story = play('Sail to the stairs at any angle, let go of the throttle: they get in by themselves', (taxi) => void atStairs(taxi, 16, 0.4), { 'water-taxi:arcade': '1' });
export const ButtonsFirst: Story = play('Nothing opens by itself: tap the button to choose customers, and again to hide the list', (taxi) => void atStairs(taxi, 22));
export const TelevisionAtHome: Story = play('The reel on the TV: tap it, or the button', (taxi) => {
  taxi.moor();
  const me = taxi.ashore();
  if (me) Object.assign(me, { w: { ...me.w, u: -2.2, v: 11.2 }, yaw: Math.PI / 2 });
});
export const VillageWorkshop: Story = play("Sail into the garage and stop: the workshop button comes up. There is another at Kg Sungai Kebun", (taxi) => {
  const [x, z] = garage(SERVICES.find((s) => s.house && s.name.includes('Setia'))!);
  taxi.teleport(x + 24, z, -Math.PI / 2);
}, { 'water-taxi:career': '{"money":50000,"rig":{"hull":70}}' });
export const TougherBoat: Story = play('Full throttle into the stairs: half the damage of before, and far fewer fires', (taxi) => void atStairs(taxi, 60));
export const WhoGoesFirst: Story = play('Three passengers aboard for three places: tap the line at the top to choose who goes first', (taxi) => {
  taxi.game.aboard = atStairs(taxi, 40).map((c, seat) => ({ ...c, id: c.id + 10, to: [7, 12, 5][seat], phase: 'aboard', seat }));
});
export const BillboardMessage: Story = play('The board changes every 10 seconds, four adverts in turn. Tap it while the message is up', (taxi) => {
  const b = BILLBOARDS[1];
  taxi.teleport(b.x + Math.sin(b.yaw) * 48, b.z + Math.cos(b.yaw) * 48, b.yaw + Math.PI, { yaw: 0 });
});
export const HoverboardGift: Story = play('Tap the board while the message is up, then tap "nah hadiah dari aku" for the hoverboard', (taxi) => {
  const b = BILLBOARDS[1];
  taxi.teleport(b.x + Math.sin(b.yaw) * 48, b.z + Math.cos(b.yaw) * 48, b.yaw + Math.PI, { yaw: 0 });
});
export const BillboardAdverts: Story = play('The board changes every 10 seconds. Tap it on Local Co-op Games or Waktu Sembahyang to read what each does', (taxi) => {
  const b = BILLBOARDS[1];
  taxi.teleport(b.x + Math.sin(b.yaw) * 48, b.z + Math.cos(b.yaw) * 48, b.yaw + Math.PI, { yaw: 0 });
});
export const RealRiver: Story = play('Kampong Ayer where it is in life: open the phone (P) for the map, north up, and tap it for a waypoint', (taxi) => {
  taxi.teleport(100, -270, 2);
});
