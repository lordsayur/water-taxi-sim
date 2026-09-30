import { createServer } from 'node:http';
import { resolve } from 'node:path';
import express from 'express';
import { attachMultiplayer } from './multiplayer';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const rootDir = resolve(import.meta.dirname, '..');

const app = express();
const httpServer = createServer(app);

attachMultiplayer(httpServer);

if (isProd) {
  app.use(express.static(resolve(rootDir, 'dist')));
} else {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({
    configFile: resolve(rootDir, 'vite.config.ts'),
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: 'mpa',
  });
  app.use(vite.middlewares);
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`water-taxi listening on http://localhost:${PORT}/`);
});
