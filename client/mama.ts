// Mama, in the phone's Messages. Cheats: ask her for money ("ma mintaku 100") and she gives it; say
// what you want to be ("mau burung", "mau buaya", "mau menambang") and you are. The services are honest work: for those she sends you to train.

/** Most she gives at once, in B$. */
const LIMIT = 10;
/** A longer number would be more than the saved career can hold. */
const PURSE = 1e9;
let spoilt = false;

import type { Duty } from '../shared/careers';
import type { ShowKind } from '../shared/shows';

export type Role = 'taxi' | Duty | 'bird' | 'croc';
const WISHES: [RegExp, Role, string][] = [
  [/menambang/i, 'taxi', 'ok, menambang tah balik'],
  [/burung/i, 'bird', 'ok, jangan tarabang jauh-jauh'],
  [/buaya/i, 'croc', 'ok, jangan makan urang ah. Selipar saja'],
];

/** Work one has to train for (shared/careers.ts). */
const TRAINED: [RegExp, string][] = [
  [/pulis|polis/i, 'Mama nda bulih bagi karaja atu. Balajar dulu di Police headquarters. Liat "Work" di phone mu'],
  [/bomba/i, 'Balajar dulu di Fire station, baru tah siram. Liat "Work" di phone mu'],
  [/bantuan|rescue|penyelamat/i, 'Bagus tu manulung urang. Balajar dulu di River assistance station. Liat "Work" di phone mu'],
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
  [/sayang|\bsyg\b|rindu|\blove\b/i, 'Sayang jua. Balik lah makan malam'],
];

/** What she answers (`turn`: how many times she has been written to), and the sen that come with it, or what one is to become, or the show she puts on. */
export function askMama(text: string, turn = 0): { reply: string; sen: number; become?: Role; show?: ShowKind } {
  spoilt ||= /\bsyg\s+mama\b/i.test(text);
  const show = /mau/i.test(text) && SHOWS.find(([word]) => word.test(text));
  if (show) return { reply: show[2], sen: 0, show: show[1] };
  const trained = /mau/i.test(text) && TRAINED.find(([word]) => word.test(text));
  if (trained) return { reply: trained[1], sen: 0 };
  const wish = /mau/i.test(text) && WISHES.find(([word]) => word.test(text));
  if (wish) return { reply: wish[2], sen: 0, become: wish[1] };
  // A number by itself answers her "Berapa?".
  if (!/minta|duit|\bbagi\b/i.test(text) && !/^\W*(b\$|\$|bnd)?\s*\d[\d,.]*\W*$/i.test(text)) {
    return { reply: ANSWERS.find(([word]) => word.test(text))?.[1] ?? CHAT[turn % CHAT.length], sen: 0 };
  }
  const [number] = /\d[\d,]*(?:\.\d+)?/.exec(text) ?? ['0'];
  const asked = Number(number.replace(/,/g, ''));
  const most = spoilt ? PURSE : LIMIT;
  const sen = Math.round(Math.min(most, asked) * 100);
  if (!sen) return { reply: 'Berapa? Tulis saja, 5 kah 10', sen: 0 };
  return { reply: !spoilt && asked > LIMIT ? 'im broke, i can only give 10bnd' : 'ok lai', sen };
}
