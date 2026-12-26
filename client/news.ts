import releases from './releases.json';

// The messages in the phone's Inbox. What is new comes from client/releases.json, which the
// release on GitHub is made from too (.github/workflows/pages.yml).

export interface Notice {
  /** Never reused: it is how we know it has been read. */
  id: string;
  icon: string;
  title: string;
  date: string;
  /** Shown by client/pane.ts, which says what may be in it. */
  html: string;
  /** Overtaken by a later one: kept to look back at, never announced. */
  old?: boolean;
  /** A page of the phone to go on to. */
  go?: { label: string; page: 'install' };
}
const plain = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The message about moving into the installed app, for whoever has not. */
export const INSTALL_ID = 'install-2';
const INSTALL: Notice = {
  id: INSTALL_ID,
  icon: '📲',
  title: 'Do not lose your boats: install the app',
  date: '2026-12-27',
  html: `
    <p>Your money and boats are kept in this browser, and a browser may clear them. The installed app keeps them safer, fills the screen and plays without internet.</p>
    <p>It is free, needs no app store and takes a minute. The guide has pictures for iPhone, Android and computers.</p>
    <p><b>On an iPhone, copy your progress first:</b> the installed app starts empty. It is the first step in the guide.</p>`,
  go: { label: '📲 Show me how, with pictures', page: 'install' },
};

export const VERSION = releases[0].version;
/** Newest first. ponytail: written into the build; upgrade path is a `notices` table in Supabase, which is why it is async. */
export async function loadNotices(): Promise<Notice[]> {
  return [
    INSTALL, // first, so it is the one announced until it is read; dropped once installed
    ...releases.map((r, i): Notice => ({
      id: `release-${r.version}`,
      icon: '✨',
      title: `What's new in ${r.version}: ${r.title}`,
      date: r.date,
      old: i > 0,
      html: `<ul>${r.notes.map((n) => `<li>${plain(n)}</li>`).join('')}</ul>`,
    })),
  ];
}

const READ_KEY = 'water-taxi:read';
const readIds = (): string[] => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(READ_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter((i) => typeof i === 'string') : [];
  } catch {
    return [];
  }
};
export const isRead = (n: Notice): boolean => !!n.old || readIds().includes(n.id);
export function markRead(id: string): void {
  if (readIds().includes(id)) return;
  try { localStorage.setItem(READ_KEY, JSON.stringify([...readIds(), id].slice(-200))); } catch { /* best-effort */ }
}
