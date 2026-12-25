import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = resolve(import.meta.dirname, 'client');

export default defineConfig({
  root,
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
