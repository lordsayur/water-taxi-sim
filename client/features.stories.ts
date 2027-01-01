import type { Meta, StoryObj } from '@storybook/html';
import { worldDocks } from '../shared/city';
import type { Customer } from '../shared/game';
import { packDrawing } from '../shared/drawing';
import { SERVICES, garage } from '../shared/harbour';
import { PLACES, fromPlace } from '../shared/places';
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
  boat: { pos: number[] };
  docks: { name: string; pos: number[]; yaw: number }[];
  quayside: { from: number; good: number }[];
  services: { kind: string; by: [number, number]; face: number }[];
  become(role: string): void;
  auditNow(): void;
  callOut(kind: string): { x: number; z: number; at: [number, number] } | null;
  strandOne(trouble: string): { v: { at: [number, number] } } | null;
  openPhone(page: string): void;
  startRace(i: number): void;
  rig: { fuel: number; bottles: number };
  toggleScope(on: boolean): void;
  ringNow(): void;
  orderNow(): void;
  traffic: { taxis: { earned: number }[]; poacher: { v: { at: [number, number] }; zone: number | null } };
  ashore(): { w: { u: number; v: number }; yaw: number } | null;
  askShow(kind: ShowKind): void;
  fastForward(sec: number): void;
  moor(): void;
  pickHour(h: number): void;
  teleport(x: number, z: number, yaw: number, view?: { yaw?: number }): void;
  weather(k: WeatherKey): void;
}

/** A sun over waves, made with the pad's own shapes. */
const DESIGN = packDrawing([
  { ink: 3, nib: 1, tool: 'oval', solid: true, pts: [[0.3, 0.14], [0.7, 0.74]] },
  { ink: 2, nib: 1, tool: 'star', solid: true, pts: [[0.38, 0.22], [0.62, 0.58]] },
  { ink: 6, nib: 2, pts: Array.from({ length: 21 }, (_, i) => [0.06 + i * 0.044, 0.72 + 0.05 * Math.sin(i * 0.95)]) },
  { ink: 7, nib: 2, pts: Array.from({ length: 21 }, (_, i) => [0.06 + i * 0.044, 0.86 + 0.05 * Math.sin(i * 0.95 + 1.5)]) },
]);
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

/** A career with all the training and permits there are. */
const TRAINED = { 'water-taxi:career': JSON.stringify({ money: 50000, rig: { vests: 4, papers: { certified: ['police', 'fire', 'rescue'], permits: { tourist: 4e12, insurance: 4e12, cargo: 4e12 } } } }) };
/** The boat off the station of that service. */
const atStation = (taxi: Taxi, kind: string) => {
  const s = taxi.services.find((v) => v.kind === kind)!;
  taxi.teleport(s.by[0] + s.face * 3, s.by[1] - 6, 0);
};
/** On duty as the fire brigade and at that call, `askew` radians from facing it. */
const called = (taxi: Taxi, kind: string, askew = 0) => {
  taxi.become('fire');
  const c = taxi.callOut(kind);
  if (c) taxi.teleport(c.at[0], c.at[1], Math.atan2(c.x - c.at[0], c.z - c.at[1]) + askew, { yaw: -askew });
};
/** On duty as the river assistance, beside a boat in that trouble. */
const helping = (taxi: Taxi, trouble: string) => {
  taxi.become('rescue');
  let c = null;
  for (let i = 0; i < 8 && !c; i++) c = taxi.strandOne(trouble);
  if (c) taxi.teleport(c.v.at[0] + 7, c.v.at[1] + 5, 0, { yaw: 0.6 });
};
export const PoliceHeadquarters: Story = play('Tap the button to train, then go on duty', (taxi) => atStation(taxi, 'police'), { 'water-taxi:career': '{"money":50000}' });
export const FireStation: Story = play('Tap the button to train, then go on duty', (taxi) => atStation(taxi, 'fire'), { 'water-taxi:career': '{"money":50000}' });
export const RiverAssistanceStation: Story = play('Tap the button to train, then go on duty', (taxi) => atStation(taxi, 'rescue'), { 'water-taxi:career': '{"money":50000}' });
export const CareersOnThePhone: Story = play('Change career, buy permits and find goods to carry', (taxi) => taxi.openPhone('work'), TRAINED);
export const PoliceBinoculars: Story = play('Drag to find a boat and hold it in the middle: who has no life vest? Then go alongside and fine them', (taxi) => {
  taxi.become('police');
  taxi.teleport(-265, 20, 2.6);
  taxi.fastForward(30);
  taxi.teleport(-265, 20, 2.6);
  taxi.toggleScope(true);
}, TRAINED);
export const IllegalFishing: Story = play('Someone is fishing inside the buoys: go alongside', (taxi) => {
  taxi.become('police');
  for (let i = 0; i < 40 && taxi.traffic.poacher.zone === null; i++) taxi.fastForward(2);
  const [x, z] = taxi.traffic.poacher.v.at;
  taxi.teleport(x + 20, z + 12, -2.1);
}, TRAINED);
export const HouseOnFire: Story = play('Turn the hoses on, then drag to aim at the flames', (taxi) => called(taxi, 'house', 0.6), TRAINED);
export const KittenOnTheRoof: Story = play('Hold still: the ladder goes up by itself', (taxi) => called(taxi, 'kitten', 1.2), TRAINED);
export const SnakeInTheHouse: Story = play('Go in, and grab only when the snake turns its back', (taxi) => called(taxi, 'snake', 1.2), TRAINED);
export const TurnABoatUpright: Story = play('Tap the button beside the boat', (taxi) => helping(taxi, 'flipped'), TRAINED);
export const TowABoat: Story = play('Make the rope fast, then follow the arrow, gently', (taxi) => helping(taxi, 'dry'), TRAINED);
export const VisitorsRing: Story = play('The phone shakes: open it and tap a reply', (taxi) => taxi.ringNow(), TRAINED);
export const RaceThroughTheVillages: Story = play('Follow the hoops between the houses. Close behind a rival you go faster', (taxi) => taxi.startRace(5), TRAINED);
export const RiverMarathon: Story = play('The whole river, past every village', (taxi) => taxi.startRace(6), TRAINED);
export const DrumKeys: Story = play('Space (or J, K, Enter) on every beat; Q and E change the pace', (taxi) => taxi.startRace(4), TRAINED);
export const TheMap: Story = play('Drag to move, pinch or scroll to zoom, ⛶ fills the screen', (taxi) => taxi.openPhone('map'), TRAINED);
export const OutOfFuel: Story = play('Paddle slowly, or open the button and pour in a bottle', (taxi) => Object.assign(taxi.rig, { fuel: 0, bottles: 2 }), TRAINED);
export const FuelBottles: Story = play('Open the button: spare bottles are sold beside the fuel', (taxi) => {
  taxi.rig.fuel = 20;
  atStation(taxi, 'fuel');
}, TRAINED);
export const QuieterRiver: Story = play('Only the nearest stairs call, and only what is near has its name over it', (taxi) => atStairs(taxi, 45), TRAINED);
export const GoodsToCarry: Story = play('Touch the stairs, open the button and load the goods', (taxi) => {
  const d = taxi.docks[taxi.quayside[0].from];
  taxi.teleport(d.pos[0] + Math.sin(d.yaw) * 18, d.pos[2] + Math.cos(d.yaw) * 18, d.yaw + Math.PI);
}, TRAINED);
export const LoadingGoods: Story = play('Touch the stairs and tap the goods: people carry them down. Unload them at the other end', (taxi) => {
  const l = taxi.quayside[0];
  l.good = 5; // sacks of rice
  const d = taxi.docks[l.from];
  taxi.teleport(d.pos[0] + Math.sin(d.yaw) * 13, d.pos[2] + Math.cos(d.yaw) * 13, d.yaw + Math.PI);
}, { ...TRAINED, 'water-taxi:arcade': '1' });
export const FirefliesAtNight: Story = play('They flash together, tree by tree', (taxi) => {
  taxi.pickHour(21);
  taxi.teleport(505, -592, 1);
}, TRAINED);

/** One of the bigger boats, and everything for its work paid for. */
const outfit = (rig: object) => ({ 'water-taxi:career': JSON.stringify({ money: 500000, rig: { vests: 24, owned: ['ferry', 'barge', 'tourist', 'cushions', 'lounge', 'mixed', 'hold', 'guide', 'derrick', 'hotbox', 'banner', 'temuai'], papers: { permits: { tourist: 4e12, insurance: 4e12, cargo: 4e12 }, food: { on: false, done: 12, stars: 4.6 } }, ...rig } }) });
const NEW = { ferry: { strake: '#f4f1e6', band: '#1f6f78', stripe: '#e2b22c', wood: '#e8e4d8', inside: '#dfe3e2', seat: '#b5653a', canopy: '#1f6f78', cowl: '#f4f1e6' }, barge: { strake: '#2f5f8f', band: '#1b2a3a', stripe: '#e0662a', wood: '#8f9a9c', inside: '#6d7a80', seat: '#a8794a', cowl: '#e0662a' } };
/** Off the workshop pontoon, with its page open. */
const atYard = (taxi: Taxi) => {
  const s = taxi.services.find((v) => v.kind === 'workshop')!;
  taxi.teleport(s.by[0], s.by[1], 0);
  taxi.openPhone('boat');
};
/** The boat before the stairs of `dock`. */
const before = (taxi: Taxi, dock: number, off = 18) => {
  const d = taxi.docks[dock];
  taxi.teleport(d.pos[0] + Math.sin(d.yaw) * off, d.pos[2] + Math.cos(d.yaw) * off, d.yaw + Math.PI);
};
export const GrandTourBoat: Story = play('A party of 18 waits: touch the stairs, choose them and call', (taxi) => {
  const from = docks.findIndex((d) => d.name.includes('Yayasan'));
  taxi.game.waiting = taxi.game.waiting.filter((c) => c.from !== from);
  taxi.game.waiting.push({ id: 91000, from, to: from, boardedAt: 0, phase: 'waiting', moveAt: 0, moveDur: 1, building: 0, destBuilding: 0, legDock: from, legBuilding: 0, waitSince: 1e9, seat: 0, shirt: 0.4, tourist: true, tour: 0, stop: 0, party: 18 });
  before(taxi, from, 20);
}, outfit({ boat: 'ferry', style: { paint: NEW.ferry, props: ['guide'] } }));
export const CargoBoat: Story = play('A bulk load waits here: touch the stairs, open the button and load it', (taxi) => {
  const load = taxi.quayside[0];
  load.good = 11;
  before(taxi, load.from);
}, outfit({ boat: 'barge', style: { paint: NEW.barge, props: ['derrick'] } }));
export const SeatsAndHold: Story = play('Open Seats & hold: padded seats, lounge chairs, or room for goods', atYard, outfit({}));
export const FoodDelivery: Story = play('The phone shakes for a new order: tap it, accept, fetch it in the city and bring it while it is hot', (taxi) => taxi.orderNow(), outfit({ style: { props: ['hotbox'] } }));
export const OneButton: Story = play('Touch the stairs: one button, with a sign for each thing to do. Tap it to see them all', (taxi) => void atStairs(taxi, 4.5));
export const DesignPad: Story = play('Open My design, then Draw: shapes, the bucket, and a picture from your device', atYard, outfit({}));
export const DesignAllOver: Story = play('One design on her sides, bow, roof, engine, stern and flag. Choose where at a workshop, under My design', (taxi) => {
  taxi.teleport(-150, 60, 2.4, { yaw: 1.2 });
}, outfit({ roof: 'temuai', style: { paint: { strake: '#f4f1e6', band: '#234f9e', stripe: '#e2b22c', canopy: '#f4f1e6', cowl: '#f4f1e6', wood: '#e8e4d8' }, props: ['banner'], marks: ['wrap', 'deck', 'roof', 'engine', 'stern'], drawing: DESIGN } }));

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
export const SwipeAdverts: Story = play('Tap the board, then swipe left for the next advert, or use the arrows', (taxi) => {
  const b = BILLBOARDS[1];
  taxi.teleport(b.x + Math.sin(b.yaw) * 48, b.z + Math.cos(b.yaw) * 48, b.yaw + Math.PI, { yaw: 0 });
});
export const RealRiver: Story = play('Kampong Ayer where it is in life: open the phone (P) for the map, north up, and tap it for a waypoint', (taxi) => {
  taxi.teleport(100, -270, 2);
});
/** Off that place for visitors, looking at it: `out` metres from its floor, `aside` across. */
const offPlace = (taxi: Taxi, name: string, out: number, aside = 0) => {
  const p = PLACES.find((q) => q.name === name)!;
  const [x, z] = fromPlace(p, aside, out);
  const [tx, tz] = fromPlace(p, 0, p.kind === 'resort' ? -10 : 12);
  taxi.teleport(x, z, Math.atan2(tx - x, tz - z), { yaw: 0 });
};
export const VillageRestaurant: Story = play('Warung Ambuyat at Kg Pekan Lama: tourists from the city ask to eat here', (taxi) => offPlace(taxi, 'Warung Ambuyat', 42, 14));
export const VillageHomestay: Story = play('Homestay Nini Bulan: visitors pay more to come and stay', (taxi) => offPlace(taxi, 'Homestay Nini Bulan', 42, 12));
export const MangroveResort: Story = play('Paya Bakau Resort has its own landing: touch the steps, guests want to go back to the city', (taxi) => offPlace(taxi, 'Paya Bakau Resort', 38, 16));
const EMBLEM = packDrawing([
  { ink: 7, nib: 0, tool: 'box', solid: true, pts: [[0, 0], [1, 1]] }, { ink: 4, nib: 0, tool: 'oval', solid: true, pts: [[0.3, 0.12], [0.7, 0.72]] },
  { ink: 1, nib: 3, pts: [[0, 0.82], [0.2, 0.74], [0.4, 0.84], [0.6, 0.74], [0.8, 0.84], [1, 0.76]] }, { ink: 6, nib: 2, pts: [[0, 0.95], [0.25, 0.9], [0.5, 0.97], [0.75, 0.9], [1, 0.96]] },
]);
/** A village half built, two boatmen at work, a flag of its own. */
const VILLAGE = { 'water-taxi:career': JSON.stringify({ money: 2500000, rig: { audited: true, company: { plots: ['house', 'restaurant', 'mosque', 'homestay', 'house', 'shop'], staff: [0, 1], till: 4200, drawing: EMBLEM, marks: ['flag', 'sign', 'wall', 'gate'] } } }) };
export const YourVillage: Story = play('Your own village beside your house, with your design on it. The phone, My village: collect, build and hire', (taxi) => taxi.teleport(395, -432, -1.1, { yaw: 0 }), VILLAGE);
export const BuildAndHire: Story = play('Buy a house first, then hire a boatman: his fares fill your till', (taxi) => taxi.openPhone('village'), { 'water-taxi:career': '{"money":400000}' });
export const WalkYourVillage: Story = play('On foot along your walkway', (taxi) => {
  taxi.moor();
  const me = taxi.ashore();
  if (me) Object.assign(me, { w: { ...me.w, u: 12, v: 12, y: 2.4 }, yaw: Math.PI / 2 });
}, VILLAGE);
export const PoliceFine: Story = play('A balance over B$10,000 is looked into once: the police fine it down to B$10,000', (taxi) => taxi.auditNow(), { 'water-taxi:career': '{"money":5000000,"rig":{"vests":4}}' });
export const EnglishBubbles: Story = play('Speech bubbles in English: the customers at these stairs call out. Change it under Settings on the phone (P)', () => {}, { 'water-taxi:speech': 'en' });
/** A newcomer: no name yet, so the game's own welcome is up. */
export const ChooseLanguage: Story = {
  render: () => {
    const frame = document.createElement('iframe');
    frame.title = 'The game';
    frame.src = '/?story';
    frame.style.cssText = 'position:fixed;inset:0;border:0;width:100%;height:100%';
    return frame;
  },
};
