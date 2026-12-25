import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = resolve(import.meta.dirname, 'client');

export default defineConfig({
  root,
  server: {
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
