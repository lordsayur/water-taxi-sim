import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = resolve(import.meta.dirname, 'client');

/** Writes sw.js, the service worker, with the list of everything this build is made of. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const extra = readdirSync(resolve(root, 'public')).filter((f) => /^(icon|ad)-|webmanifest$/.test(f));
    const files = [...Object.keys(bundle).filter((f) => !/\.(html|map)$/.test(f)), ...extra];
    const hash = createHash('sha256');
    for (const f of Object.values(bundle)) hash.update(f.fileName).update(f.type === 'asset' ? f.source : f.code);
    for (const f of extra) hash.update(readFileSync(resolve(root, 'public', f)));
    const sw = readFileSync(resolve(root, 'sw.js'), 'utf8');
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace("['__FILES__']", JSON.stringify(['./', ...files.map((f) => `./${f}`)])) });
  },
});

/** Dev server only: a game opened with `?story` (client/features.stories.ts) remembers what the address says and nothing else,
 * and forgets it with the page. */
const storyMemory = (): Plugin => ({
  name: 'story-memory',
  apply: 'serve',
  transformIndexHtml: () => [{
    tag: 'script',
    injectTo: 'head-prepend',
    children: `if (new URLSearchParams(location.search).has('story')) for (const name of ['localStorage', 'sessionStorage']) {
      const kept = new Map(new URLSearchParams(location.search));
      Object.defineProperty(window, name, { value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) } });
    }`,
  }],
});

export default defineConfig({
  root,
  plugins: [offline(), storyMemory()],
  // Relative URLs, so the build also works under a sub-path (GitHub Pages).
  base: './',
  server: {
    // Cloudflare caches .css for hours (and tells browsers to) unless it is no-store, which
    // pairs new code with an old stylesheet on the public dev route.
    headers: { 'Cache-Control': 'no-store' },
    allowedHosts: ['.try.routeup.dev', '.team.routeup.dev', '.localhost', '.lordsayur.fyi'],
  },
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        game: resolve(root, 'index.html'),
      },
    },
  },
});
