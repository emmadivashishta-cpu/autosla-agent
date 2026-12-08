import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import workflowRoutes from './routes/workflowRoutes.js';
import seedRoutes from './routes/seedRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

export function createApp() {
  const app = express();

  const allowedOrigins = new Set(
    [...env.CORS_ORIGIN.split(','), env.FRONTEND_URL]
      .map((s) => s.trim())
      .filter(Boolean)
  );
  allowedOrigins.add('http://localhost:5173');

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin)) return callback(null, true);
        if (/^https:\/\/[a-zA-Z0-9-]+\.vercel\.app$/.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS policy blocked origin: ${origin}`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'autosla-backend',
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/auth', (_req, res) => {
    res.status(404).json({ error: 'Auth endpoint not found.' });
  });
  app.use('/api/workflows', workflowRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', seedRoutes);

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, req, res, _next) => {
    const statusCode = err.statusCode || 500;
    if (statusCode >= 500) {
      console.error('[AutoSLA Error]', err);
    }
    res.status(statusCode).json({
      error: err.message || 'Internal server error',
    });
  });

  return app;
}
