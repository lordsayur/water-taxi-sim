// Mama, in the phone's Messages. Cheats: ask her for money ("ma mintaku 100") and she gives it; say
// what you want to be ("mau pulis", "mau bomba", "mau burung", "mau buaya", "mau menambang") and you are.

/** Most she gives at once, in B$: a longer number would be more than the saved career can hold. */
const PURSE = 1e9;

import type { ShowKind } from '../shared/shows';

export type Role = 'taxi' | 'police' | 'fire' | 'bird' | 'croc';
const WISHES: [RegExp, Role, string][] = [
  [/pulis/i, 'police', 'ok, jaga sungai bisai-bisai'],
  [/bomba/i, 'fire', 'ok, siram bisai-bisai, jangan tah luan basah'],
  [/menambang/i, 'taxi', 'ok, menambang tah balik'],
  [/burung/i, 'bird', 'ok, jangan tarabang jauh-jauh'],
  [/buaya/i, 'croc', 'ok, jangan makan urang ah. Selipar saja'],
];

const SHOWS: [RegExp, ShowKind, string][] = [
  [/drone\s*show/i, 'drones', 'ok, liat ke langit'],
  [/bunga\s*api/i, 'fireworks', 'ok, jangan main dakat rumah'],
];

/** What she says to anything else, one after another, so she never says the same twice running. */
const CHAT = [
  'Sudah makan?', 'Hati-hati di sungai ah', 'Pakai life vest jangan lupa', 'Jangan balik malam-malam', 'Mama masak ambuyat ni, balik awal',
  'Banyak penumpang hari ani?', 'Minyak perahu cukup kah?', 'Ingat sembahyang ah', 'Jangan laju-laju bawa perahu', 'Mama doakan rezeki mu murah',
];
const ANSWERS: [RegExp, string][] = [
  [/as+ala+mu|\bsalam\b/i, 'Waalaikumsalam. Di mana kau ani?'],
  [/\b(al?um|belum|balum|lapar)\b/i, 'Makan dulu, baru menambang'],
  [/\b(su)?dah\b|\bsdh\b|kanyang/i, 'Bagus. Minum aing banyak-banyak'],
  [/makasih|terima kasih|\btq\b|thank/i, 'Sama-sama, sayang mama'],
  [/sayang|rindu|\blove\b/i, 'Sayang jua. Balik lah makan malam'],
];

/** What she answers (`turn`: how many times she has been written to), and the sen that come with it, or what one is to become, or the show she puts on. */
export function askMama(text: string, turn = 0): { reply: string; sen: number; become?: Role; show?: ShowKind } {
  const show = /mau/i.test(text) && SHOWS.find(([word]) => word.test(text));
  if (show) return { reply: show[2], sen: 0, show: show[1] };
  const wish = /mau/i.test(text) && WISHES.find(([word]) => word.test(text));
  if (wish) return { reply: wish[2], sen: 0, become: wish[1] };
  // A number by itself answers her "Berapa?".
  if (!/minta|duit|\bbagi\b/i.test(text) && !/^\W*(b\$|\$|bnd)?\s*\d[\d,.]*\W*$/i.test(text)) {
    return { reply: ANSWERS.find(([word]) => word.test(text))?.[1] ?? CHAT[turn % CHAT.length], sen: 0 };
  }
  const [number] = /\d[\d,]*(?:\.\d+)?/.exec(text) ?? ['0'];
  const sen = Math.round(Math.min(PURSE, Number(number.replace(/,/g, ''))) * 100);
  return sen ? { reply: 'ok lai', sen } : { reply: 'Berapa? Tulis saja, 50 kah 100', sen: 0 };
}
