import path from 'node:path';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import orgRoutes from './routes/organizations.js';
import flagRoutes from './routes/flags.js';
import userRoutes from './routes/users.js';
import auditRoutes from './routes/audit.js';
import { errorHandler, notFound } from './errors.js';

// Request flow:
//   client → cors → json body parser → [logger] → route → (throw) → errorHandler
//                                                       └→ notFound (unmatched)

export function createApp() {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '16kb' }));
  if (process.env.NODE_ENV !== 'test') {
    app.use((req, _res, next) => {
      console.log(`${req.method} ${req.url}`);
      next();
    });
  }

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/organizations', orgRoutes);
  app.use('/api/flags', flagRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/audit', auditRoutes);

  // In production (e.g. the Docker image) the API also serves the built React
  // app from FRONTEND_DIST, so everything lives on one origin and port. Set
  // FRONTEND_DIST to the frontend's dist/ directory to enable this.
  const distDir = process.env.FRONTEND_DIST;
  if (distDir) {
    app.use(express.static(distDir));
    // SPA fallback: any non-API GET returns index.html so client routing works.
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

// Start a listener only when run directly (not when imported by tests).
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const required = ['JWT_SECRET', 'SUPER_ADMIN_USER', 'SUPER_ADMIN_PASS'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(
      `FATAL: missing required env vars: ${missing.join(', ')}.\n` +
        'Copy backend/.env.example to backend/.env and fill them in.'
    );
    process.exit(1);
  }
  const port = process.env.PORT || 4000;
  createApp().listen(port, () => {
    console.log(`Feature-flag API listening on http://localhost:${port}`);
  });
}
