// Mama, in the phone's Messages. Cheats: ask her for money ("ma mintaku 100") and she gives it; say
// what you want to be ("mau pulis", "mau bomba", "mau burung", "mau menambang") and you are.

/** Most she gives at once, in B$: a longer number would be more than the saved career can hold. */
const PURSE = 1e9;

import type { ShowKind } from '../shared/shows';

export type Role = 'taxi' | 'police' | 'fire' | 'bird';
const WISHES: [RegExp, Role, string][] = [
  [/pulis/i, 'police', 'ok, jaga sungai bisai-bisai'],
  [/bomba/i, 'fire', 'ok, siram bisai-bisai, jangan tah luan basah'],
  [/menambang/i, 'taxi', 'ok, menambang tah balik'],
  [/burung/i, 'bird', 'ok, jangan tarabang jauh-jauh'],
];

const SHOWS: [RegExp, ShowKind, string][] = [
  [/drone\s*show/i, 'drones', 'ok, liat ke langit'],
  [/bunga\s*api/i, 'fireworks', 'ok, jangan main dakat rumah'],
];

/** What she answers, and the sen that come with it, or what one is to become, or the show she puts on. */
export function askMama(text: string): { reply: string; sen: number; become?: Role; show?: ShowKind } {
  const show = /mau/i.test(text) && SHOWS.find(([word]) => word.test(text));
  if (show) return { reply: show[2], sen: 0, show: show[1] };
  const wish = /mau/i.test(text) && WISHES.find(([word]) => word.test(text));
  if (wish) return { reply: wish[2], sen: 0, become: wish[1] };
  if (!/minta/i.test(text)) return { reply: 'Sudah makan?', sen: 0 };
  const [number] = /\d[\d,]*(?:\.\d+)?/.exec(text) ?? ['0'];
  const sen = Math.round(Math.min(PURSE, Number(number.replace(/,/g, ''))) * 100);
  return sen ? { reply: 'ok lai', sen } : { reply: 'Berapa?', sen: 0 };
}
