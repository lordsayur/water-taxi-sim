import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import worker, { type Env } from '../server/feedback';
import { FORMS, toIssue, type FormKind } from '../shared/feedback';

const idea = { title: 'More boats', area: 'Races', idea: 'Hi @someone, see #1 <img src=x>' };

test('a form becomes a tidy issue that pings nobody', () => {
  const i = toIssue({ kind: 'suggestion', answers: idea, device: 'Phone' })!;
  assert.equal(i.title, 'Idea: More boats');
  assert.deepEqual(i.labels, ['enhancement']);
  assert.ok(i.body.includes('### What is it about?\n\nRaces') && i.body.includes('### Device\n\nPhone'));
  assert.ok(!/@someone|#1|(?<!\\)</.test(i.body), i.body);
});

test('web addresses still open', () => {
  const url = 'https://example.com/search?q=jong+batu&sp_pids=1,2';
  assert.ok(toIssue({ kind: 'suggestion', answers: { ...idea, idea: `See ${url} *now*` } })!.body.includes(`See ${url} \\*now\\*`));
});

test('incomplete, invented or oversized answers are refused', () => {
  for (const bad of [null, 'x', {}, { kind: 'constructor', answers: idea }, { kind: 'suggestion' },
    ...[{ title: '  ' }, { area: 'Nowhere' }, { idea: 'x'.repeat(1501) }, { idea: ['x'] }].map((o) => ({ kind: 'suggestion', answers: { ...idea, ...o } }))]) {
    assert.equal(toIssue(bad), null, JSON.stringify(bad)?.slice(0, 80));
  }
});

test('the choices match the forms on GitHub', () => {
  for (const kind of Object.keys(FORMS) as FormKind[]) {
    const yml = readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${kind}.yml`, import.meta.url), 'utf8');
    const there = [...yml.matchAll(/^ {8}- (.+)$/gm)].map((m) => m[1]).sort();
    assert.deepEqual(FORMS[kind].fields.flatMap((f) => f.options ?? []).sort(), there);
  }
});

test('the Worker posts with its token, for the game only, within limits', async (t) => {
  const calls: RequestInit[] = [];
  let status = 201;
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    calls.push(init);
    return new Response('{}', { status });
  });
  let left = 9;
  const env: Env = { GITHUB_TOKEN: 'secret', EACH: { limit: async () => ({ success: left-- > 0 }) }, ALL: { limit: async () => ({ success: true }) } };
  const send = async (extra = {}, origin = 'https://lordsayur.github.io', e = env) => {
    const body = JSON.stringify({ kind: 'suggestion', answers: idea, ...extra });
    return worker.fetch(new Request('https://worker/', { method: 'POST', headers: { origin, 'content-length': String(body.length) }, body }), e);
  };
  const first = await send();
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('access-control-allow-origin'), 'https://lordsayur.github.io');
  assert.equal((calls[0].headers as Record<string, string>).Authorization, 'Bearer secret');
  assert.equal((await send({ website: 'spam' })).status, 200);
  assert.equal((await send({ kind: 'nope' })).status, 400);
  assert.equal((await send({}, 'https://elsewhere.example')).status, 403);
  assert.equal((await send({}, undefined, { ...env, GITHUB_TOKEN: undefined })).status, 503);
  assert.equal(calls.length, 1, 'none of those reached GitHub');
  status = 401;
  assert.equal((await send()).status, 502);
  left = 0;
  assert.equal((await send()).status, 429);
});
