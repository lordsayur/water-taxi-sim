// What people on the river tell each other. News starts at the stairs nearest to where it happened and
// goes wherever its hearers are carried, by the player's boat or a rival's; pure, spoken in client/main.ts.

export type Topic = 'fire' | 'bump' | 'snatch' | 'top' | 'slow' | 'wild' | 'capsized' | 'fell' | 'crashed' | 'won' | 'saved'
  | Tip
  | 'dronesSoon' | 'dronesTonight' | 'dronesPast' | 'fireworksSoon' | 'fireworksTonight' | 'fireworksPast';
/** Things one can do here that the player may not know of: told as hearsay until they have tried them. */
export const TIPS = ['food', 'village', 'hire', 'careers', 'permits', 'goods', 'fishing', 'races', 'drum', 'seaplane', 'resorts', 'design', 'hens', 'coconuts', 'walk', 'bottles', 'berangan', 'friends'] as const;
export type Tip = (typeof TIPS)[number];
export interface Item { topic: Topic; who?: string }
export interface News extends Item { at: number; heard: Set<number> }
/** Seconds after which nobody talks of it any more, and how many things are talked of at once. */
const [STALE, MOST] = [900, 12];

/** Something happened near `dock`; told again, it is fresh again. */
export function tell(all: News[], topic: Topic, who: string | undefined, dock: number, now: number): void {
  const old = all.find((n) => n.topic === topic && n.who === who);
  if (old) {
    old.at = now;
    old.heard.add(dock);
    return;
  }
  all.push({ topic, who, at: now, heard: new Set([dock]) });
  if (all.length > MOST) all.shift();
}
/** Someone from `from` has got off at `to`: what they know there is known here. */
export function carry(all: News[], from: number, to: number): void {
  for (const n of all) if (n.heard.has(from)) n.heard.add(to);
}
/** What they know at a dock. */
export const heardAt = (all: News[], dock: number, now: number): News[] => all.filter((n) => n.heard.has(dock) && now - n.at < STALE);

/** Talk of the shows of New Year's Eve (shared/shows.ts), by the player's own clock: the week before, the day, and three days after. */
export function showTalk(now: Date): Item[] {
  const [m, d, h] = [now.getMonth(), now.getDate(), now.getHours()];
  if (m === 11 && d === 31) return h < 21 ? [{ topic: 'dronesTonight' }, { topic: 'fireworksTonight' }] : [{ topic: 'fireworksTonight' }];
  if (m === 11 && d >= 24) return [{ topic: 'dronesSoon' }, { topic: 'fireworksSoon' }];
  return m === 0 && d <= 3 ? [{ topic: 'dronesPast' }, { topic: 'fireworksPast' }] : [];
}

/** Locals (hearsay starts with "abarnya", khabarnya: "they say"), then visitors. `@` is who it is about; the player is only ever "that boatman". */
export const LINES: Record<Topic, [string[], string[]]> = {
  fire: [['Abarnya perahu @ tabakar tadi! 🔥', 'Dangar kah? @ kana bomba! 🚒', 'Kesian @, hangus perahunya 😔'], ["@'s boat caught fire! 🔥", 'Did you hear about @? 🚒']],
  bump: [['Abarnya @ balanggar tadi! 💥', 'Jangan naik @, inda liat jalan 🙈'], ['@ had a crash today! 💥']],
  snatch: [['Abarnya @ suka marabut urang 😏', 'Capat jua @ atu mengambil urang 👀'], ['@ steals all the customers 😏']],
  top: [['Abarnya @ paling banyak duit hari ani 🤑', 'Kaya sudah @ atu 💰'], ['@ earns the most, they say 🤑']],
  slow: [['Abarnya @ atu lambat, bawa bantal 😴', 'Naik @? Siput pun laju lagi 🐌'], ['@ is slow. Bring a pillow 😴']],
  wild: [['Naik @, baca doa dulu 🤲', '@ atu macam balumba saja 🏁', 'Tudung ku tabang naik @ 🧕💨'], ['@ drives like a race! 🏁', 'Hold your hat with @ 👒']],
  capsized: [['Atu ia, yang tabalik perahunya! 🙃', 'Abarnya penambang ani tabalik tadi 🤭'], ['That one turned over! 🙃']],
  fell: [['Abarnya ada urang gugur dari perahunya 😱', 'Naik ia ani, pandai barenang dulu 🏊'], ['Someone fell off that boat! 😱']],
  crashed: [['Ia ani yang malanggar tadi 🤕', 'Tiang pun dilanggarnya 🤦'], ['That one hits things 🤕']],
  won: [['Abarnya ia ani manang lumba! 🏆', 'Juara lumba bah ni! 😍'], ['That one won the race! 🏆']],
  saved: [['Abarnya ia ani manyalamatkan urang 🦸', 'Baik ati penambang ani 🥹'], ['That boatman saved someone 🦸']],
  food: [['Abarnya bulih delivery makanan! 🍱', 'Lapar ku… ordar di laparku tah 🛵', 'Abarnya menghantar makanan banyak tip 🤑'], ['You can deliver food by boat here! 🍱']],
  village: [['Abarnya bulih bina kampung sendiri! 🏘️', 'Sebalah rumah atu bulih bina masjid 🕌', 'Siapa bina kedai, usin masuk sendiri 💰'], ['They say you can build your own village! 🏘️']],
  hire: [['Abarnya bulih ambil pemandu, dapat cut! 💼', 'Jadi towkay perahu, senang hidup 😎'], ['Some boatmen run a whole company 💼']],
  careers: [['Abarnya bomba cari urang! 🚒', 'Kan jadi pulis? Balajar di balai 🚓', 'Bantuan sungai pun cari urang 🛟'], ['The fire brigade is hiring! 🚒']],
  permits: [['Abarnya ada lesen, palancung tempah terus 📱', 'Tiada insurans? Kana denda tu 🧾'], ['With a licence, tourists message you 📱']],
  goods: [['Kotak 📦 di tangga atu, bawa dapat upah 💵', 'Abarnya kedai cari perahu bawa barang 📦'], ['Those boxes pay well 📦']],
  fishing: [['Abarnya bulih mamancing dari perahu! 🎣', 'Ikan jual di Tamu Kianggeh, mahal 🐟'], ['You can fish from the boat! 🎣']],
  races: [['Abarnya lumba ani lalu dalam kampung! 🏁', 'Lumba dari hulu ke hilir, hadiah basar 🏆'], ['There are boat races through the villages! 🏁']],
  drum: [['Abarnya regata cari tukang gandang 🥁', 'Dum, dum, dum! Ikut gandang 🥁'], ['They race to a drum here! 🥁']],
  seaplane: [['Abarnya ada perahu bulih tarabang! 🛩️', 'Palancung bayar tiga kali kalau tarabang 🤑'], ['A boat that flies? I want that! 🛩️']],
  resorts: [['Abarnya ada resort di Paya Bakau 🌴', 'Palancung cari homestay, bang 🏡'], ['Is there a resort in the mangroves? 🌴']],
  design: [['Abarnya bulih lukis bendera sendiri! 🎨', 'Perahu siapa bisai banar tu? 🎨'], ['Draw your own flag at the workshop! 🎨']],
  hens: [['Ayam di rumahnya lapas lagi! 🐔', 'Abarnya kana lompat baru dapat ayam 🐔'], ['Someone has chickens running loose 🐔']],
  coconuts: [['Abarnya bulih panjat pokok kelapa 🥥', 'Dari atas pokok, nampak satu sungai 👀'], ['You can climb the palms here! 🥥']],
  walk: [['Bulih turun bajalan di kampung, bang 🚶', 'Abarnya Yayasan bisai, singgah tah 🛍️'], ['You can step ashore and walk 🚶']],
  bottles: [['Abarnya ada minyak dalam botol di stesen ⛽', 'Simpan botol minyak, jangan lagi bakayuh 🛶'], ['Keep a spare fuel bottle! ⛽']],
  berangan: [['Abarnya bulih bayar pakai berangan 🍌', 'Nada tunai? Berangan saja 🍌'], ['Does he take berangan? 🍌']],
  friends: [['Abarnya bulih main sama kawan! 👥', 'Ajak kawan, lumba basama 👥'], ['You can play with friends here! 👥']],
  dronesSoon: [['Abarnya malam Tahun Baru ada dron! 🛸', 'Dron pukul 9, 31 haribulan 🛸'], ['Drones on New Year\'s Eve, 9 pm! 🛸']],
  dronesTonight: [['Abarnya malam ani ada dron, pukul 9! 🛸', 'Jangan lupa liat langit, pukul 9 👀'], ['Drones tonight at 9! 🛸']],
  dronesPast: [['Bisai dron atu hari! 🛸😍', 'Nampak kau pisang tidur di langit? 🍌'], ['Those drones were amazing! 🛸']],
  fireworksSoon: [['Abarnya ada bunga api malam Tahun Baru! 🎆', 'Cari tampat awal, ada bunga api 🎆'], ['Fireworks at midnight on the 31st! 🎆']],
  fireworksTonight: [['Abarnya tangah malam ani ada bunga api! 🎆', 'Jangan tidur awal, ada bunga api 🎆'], ['Fireworks at midnight tonight! 🎆']],
  fireworksPast: [['Kuat jua bunga api atu hari! 🎆', 'Kucing ku takut bunga api 🙀'], ['What fireworks! 🎆']],
};
export const REPLIES: [string[], string[]] = [['Iatah! 😳', 'Banar kah? 👀', 'Siapa padah? 🤔', 'Au, ku dangar jua 👂', 'Jangan padah urang ah 🤫', 'Mak oi! 😱'], ['No way! 😳', 'Really? 👀', 'Who told you? 🤔', 'I heard that too 👂']];
const one = (list: string[], roll: number): string => list[Math.floor(roll * list.length) % list.length];
/** `roll` is 0 to 1; `say` words the line before the name goes in. */
export const lineOf = ({ topic, who = '' }: Item, tourist: boolean, roll: number, say = (line: string) => line): string => say(one(LINES[topic][tourist ? 1 : 0], roll)).replaceAll('@', who);
export const replyOf = (tourist: boolean, roll: number, say = (line: string) => line): string => say(one(REPLIES[tourist ? 1 : 0], roll));
