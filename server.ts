import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/createApp';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const { app } = await createApiApp();
  const httpServer = http.createServer(app);

  // --- Vite / Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ...(hmrDisabled ? { ws: false } : {}),
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      let cachedNoopViteClient: string | null = null;
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          if (!cachedNoopViteClient) {
            const transformed = await vite.transformRequest('/@vite/client');
            if (transformed?.code) {
              const patched = transformed.code.replace(
                /const transport = normalizeModuleRunnerTransport\([\s\S]*?\}\)\(\)\);/,
                'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
              );
              if (patched !== transformed.code) {
                cachedNoopViteClient = patched;
              }
            }
          }
          if (cachedNoopViteClient) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.send(cachedNoopViteClient);
            return;
          }
        } catch {
          // Fall through to Vite middleware if transform fails
        }
        next();
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.sendFile(path.join(distPath, 'manifest.webmanifest'));
    });
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Service-Worker-Allowed', '/');
      res.sendFile(path.join(distPath, 'sw.js'));
    });
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`TKA ASAS SD server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
