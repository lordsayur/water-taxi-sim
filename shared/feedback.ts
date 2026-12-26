// The feedback forms, filled in on the phone and turned into GitHub issues by a Worker
// (server/feedback.ts), so players need no GitHub account. .github/ISSUE_TEMPLATE asks the same
// of people who start on GitHub; tests/feedback.test.ts keeps the choices alike.

export interface Field {
  id: string;
  label: string;
  /** Choices; without them the player writes. */
  options?: string[];
  /** A single line. */
  short?: boolean;
  optional?: boolean;
}
export type FormKind = 'bug' | 'suggestion';
export const FORMS: Record<FormKind, { name: string; prefix: string; labels: string[]; fields: Field[] }> = {
  bug: {
    name: 'Report a bug',
    prefix: 'Bug: ',
    labels: ['bug'],
    fields: [
      { id: 'title', label: 'In a few words', short: true },
      { id: 'area', label: 'Where is the problem?', options: ['Driving or steering', 'Landing, boarding or customers', 'Races', 'Fuel, damage, loans or the workshop', 'Map, waypoints or phone', 'Other boats', 'Graphics or speed', 'Multiplayer', 'Something else'] },
      { id: 'effect', label: 'How bad is it?', options: ['I cannot play at all', 'I got stuck but could carry on', 'It works but looks or feels wrong'] },
      { id: 'often', label: 'How often does it happen?', options: ['Every time', 'Sometimes', 'Only once'] },
      { id: 'steps', label: 'What were you doing?' },
      { id: 'expected', label: 'What should have happened?' },
    ],
  },
  suggestion: {
    name: 'Suggest an idea',
    prefix: 'Idea: ',
    labels: ['enhancement'],
    fields: [
      { id: 'title', label: 'In a few words', short: true },
      { id: 'area', label: 'What is it about?', options: ['Places and scenery', 'Boats and parts', 'Customers and trips', 'Races', 'Traffic and wildlife', 'Map and phone', 'Controls', 'Multiplayer', 'Something else'] },
      { id: 'idea', label: 'What would you like?' },
      { id: 'why', label: 'Why would it make the game better?', optional: true },
    ],
  },
};
/** The most a player can write in one box. */
export const lengthOf = (f: Field): number => (f.short ? 80 : 1500);

/** Plain text on GitHub: no formatting, pictures, or @names and #numbers that ping people. Web
 * addresses are left alone, or they would not open. */
const plain = (s: string) => s.split(/(https?:\/\/[\w\-./?=&%+,:;~]+)/).map((p, i) => (i % 2 ? p : p.replace(/[\\`*_{}[\]<>!|~]/g, '\\$&').replace(/[@#]/g, '$&\u200b'))).join('');

/** The issue for a filled-in form, or null if it is not one. Trusts nothing. */
export function toIssue(input: unknown): { title: string; body: string; labels: string[] } | null {
  if (typeof input !== 'object' || !input) return null;
  const { kind, answers, device } = input as Record<string, unknown>;
  if ((kind !== 'bug' && kind !== 'suggestion') || typeof answers !== 'object' || !answers) return null;
  const form = FORMS[kind];
  const got = new Map<string, string>();
  for (const f of form.fields) {
    const raw = (answers as Record<string, unknown>)[f.id] ?? '';
    if (typeof raw !== 'string') return null;
    const v = raw.trim();
    if (v.length > lengthOf(f) || (!v && !f.optional) || (v && f.options && !f.options.includes(v))) return null;
    got.set(f.id, f.short ? v.replace(/\s+/g, ' ') : v);
  }
  const rest = form.fields.filter((f) => f.id !== 'title' && got.get(f.id));
  const body = rest.map((f) => `### ${f.label}\n\n${plain(got.get(f.id)!)}`);
  if (typeof device === 'string' && device) body.push(`### Device\n\n${plain(device.slice(0, 200))}`);
  return { title: form.prefix + got.get('title')!.replace(/[@#]/g, '$&\u200b'), body: `${body.join('\n\n')}\n\n---\nSent from the game by a player.`, labels: form.labels };
}
