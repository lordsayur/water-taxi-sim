// Mama, in the phone's Messages: ask her for money ("ma mintaku 100") and she gives it. A cheat.

/** Most she gives at once, in B$: a longer number would be more than the saved career can hold. */
const PURSE = 1e9;

/** What she answers, and the sen that come with it. */
export function askMama(text: string): { reply: string; sen: number } {
  if (!/minta/i.test(text)) return { reply: 'Sudah makan?', sen: 0 };
  const [number] = /\d[\d,]*(?:\.\d+)?/.exec(text) ?? ['0'];
  const sen = Math.round(Math.min(PURSE, Number(number.replace(/,/g, ''))) * 100);
  return sen ? { reply: 'ok lai', sen } : { reply: 'Berapa?', sen: 0 };
}
