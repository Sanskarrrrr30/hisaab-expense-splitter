import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authRoutes, requireUser } from './auth.js';
import { startDemo } from './demo.js';
import { groupRoutes, inviteRoutes } from './groups.js';

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    });
    next();
  });
  app.use(express.json({ limit: '50kb' }));
  app.use('/api', (req, res, next) => {
    req.body ??= {};
    next();
  });

  app.use('/api/auth', authRoutes(db, startDemo));
  app.use('/api/groups', requireUser(db), groupRoutes(db));
  app.use('/api/invites', requireUser(db), inviteRoutes(db));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // After "npm run build", this server also serves the React app.
  const dist = fileURLToPath(new URL('../client/dist', import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res) => res.sendFile('index.html', { root: dist }));
  }

  // Express sends every thrown error here.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') err.message = 'The request was not valid JSON.';
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error: status >= 500 ? 'Something broke on our side. Try again.' : err.message,
    });
  });
  return app;
}
