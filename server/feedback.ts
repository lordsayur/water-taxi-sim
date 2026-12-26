import { toIssue } from '../shared/feedback';

// A Cloudflare Worker, not part of the game's server: a player's form becomes a GitHub issue,
// posted with the owner's token, so players need no account and the token never reaches them.
// Set up by .github/workflows/pages.yml from the repository's secrets; see README.

interface Limit { limit(of: { key: string }): Promise<{ success: boolean }> }
export interface Env {
  /** Fine-grained: this repository, Issues: read and write, nothing else. */
  GITHUB_TOKEN?: string;
  /** Messages a minute: from one address, and from everyone (server/wrangler.toml). */
  EACH: Limit;
  ALL: Limit;
}
const REPO = 'lordsayur/water-taxi-sim';
/** The published game, and the dev link. */
const ORIGINS = ['https://lordsayur.github.io', 'https://water-taxi-dev.lordsayur.fyi'];

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('origin') ?? '';
    if (!ORIGINS.includes(origin)) return new Response('Water taxi feedback', { status: 403 });
    const answer = (status: number) => new Response(null, { status, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } });
    if (req.method === 'OPTIONS') return answer(204);
    if (req.method !== 'POST') return answer(405);
    if (Number(req.headers.get('content-length') ?? Infinity) > 20_000) return answer(413);
    const form: unknown = await req.json().catch(() => null);
    const issue = toIssue(form);
    if (!issue) return answer(400);
    // A box people cannot see: only bots fill it in. Let them think it worked.
    if ((form as { website?: unknown }).website) return answer(200);
    // ponytail: Cloudflare counts per data centre; add a captcha (Turnstile) if bots find it.
    if (!(await env.EACH.limit({ key: req.headers.get('cf-connecting-ip') ?? '' })).success || !(await env.ALL.limit({ key: 'all' })).success) return answer(429);
    if (!env.GITHUB_TOKEN) return answer(503);
    const made = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'water-taxi', 'Content-Type': 'application/json' },
      body: JSON.stringify(issue),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (made?.status !== 201) console.error('GitHub said', made?.status ?? 'nothing');
    return answer(made?.status === 201 ? 200 : 502);
  },
};
