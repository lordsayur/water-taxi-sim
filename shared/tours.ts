import { JONG_BATU_VIEW, SWAMP } from './islands';

/** What tourists ask to be shown, from any jetty on the city side and back to it. */
export interface Tour {
  name: string;
  stops: { name: string; x: number; z: number; r: number; /** Not always just there: the crocodile (shared/croc.ts). */ wild?: true }[];
}

/** Pictures they take at a stop, seconds for each, and metres a second past which every one is a blur. */
export const PICTURES = { each: 5, count: 4, still: 1.4 };
/** From the air: metres off at which a sight fills the window, seconds for each picture, and times the fare tourists pay to have flown. */
export const ALOFT = { within: 95, each: 1.5, fare: 3 };
/** At the crocodile's: closer for each one, and worth more, sen; and for all of them without once frightening him. */
export const SHOTS = [{ within: 18, sen: 300 }, { within: 13, sen: 700 }, { within: 9, sen: 1500 }];
export const UNSEEN_BONUS = 1500;
/** How often they then ask the boatman to take one of them, how many good ones they want, how many tries they stand for,
 * and what each is worth, and all of them at the first try, sen. */
export const PORTRAIT = { asks: 0.5, want: 3, tries: 6, sen: 400, perfect: 800 };

export const TOURS: Tour[] = [
  {
    name: 'City waterfront tour',
    stops: [
      { name: 'Yayasan and the mosque', x: -264, z: 110, r: 16 },
      { name: 'Bandar waterfront', x: -262, z: -20, r: 16 },
      { name: 'Sungai Kianggeh', x: -335, z: -110, r: 9 },
    ],
  },
  {
    name: 'Kampong Ayer tour',
    stops: [
      { name: 'the open river', x: -170, z: -120, r: 18 },
      { name: "the houses of Kg Setia 'A'", x: -60, z: -60, r: 16 },
      { name: 'the heart of Kampong Ayer', x: 0, z: 0, r: 16 },
    ],
  },
  {
    name: 'Monkeys and bridge tour',
    stops: [
      { name: 'proboscis monkeys in the mangroves', x: 50, z: -140, r: 16 },
      { name: 'the RIPAS bridge', x: 255, z: -20, r: 18 },
      { name: 'the heart of Kampong Ayer', x: 0, z: 0, r: 16 },
    ],
  },
  {
    name: 'Legend of Jong Batu tour',
    stops: [
      { name: 'the heart of Kampong Ayer', x: 0, z: 0, r: 16 },
      { name: 'Jong Batu', ...JONG_BATU_VIEW, r: 16 },
    ],
  },
  {
    name: 'Mangrove and crocodile tour',
    stops: [
      { name: 'Si Buaya, the crocodile of Paya Bakau', ...SWAMP, r: 18, wild: true },
      { name: 'proboscis monkeys in the mangroves', x: 50, z: -140, r: 16 },
    ],
  },
];

/** Told beside the royal jong (JONG in shared/islands.ts). */
export const JONG_STORY = 'A jong: the great teak ship of these islands, some 70 m long, with four masts and sails of woven matting. In ships of her day Sultan Bolkiah, who ruled from 1485 to 1524, sailed round Borneo. He loved music, so they called him Nakhoda Ragam, the singing captain. No picture of his own ship is known: this one is imagined.';
export const JONG_BATU_LEGEND = 'Nakhoda Manis left Kampong Ayer poor and came home a rich captain. His old mother, Dang Ambon, paddled out to greet him, but he was ashamed of her and had her boat pushed away. She cursed him. A storm rose, the ship went down, and by morning it had turned to stone, its bow still above the water.';
