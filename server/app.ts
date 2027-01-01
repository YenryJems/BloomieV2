import './env.ts';
import express from 'express';
import cookieParser from 'cookie-parser';
import { initDatabaseSchema, checkDatabaseHealth } from './db.ts';
import { attachAuthUser, authRouter } from './auth.ts';
import { schoolworksRouter } from './routes/schoolworks.ts';
import { studyGuidesRouter, aiRouter } from './routes/studyGuides.ts';
import { workspaceRouter } from './routes/workspace.ts';

export const app = express();

// Trust Vercel / reverse proxy headers so secure cookies & IPs work properly
app.set('trust proxy', 1);

app.use(express.json({ limit: '14mb' }));
app.use(express.urlencoded({ extended: true, limit: '14mb' }));
app.use(cookieParser());

// Ensure Lakebase Postgres schema is initialized once per process/cold start
let schemaInitPromise: Promise<void> | null = null;
export function ensureSchemaInitialized(): Promise<void> {
  if (!schemaInitPromise) {
    schemaInitPromise = initDatabaseSchema().catch((err) => {
      console.error('[Server] Database schema init error:', err?.message || err);
      schemaInitPromise = null;
      throw err;
    });
  }
  return schemaInitPromise;
}

app.use('/api', async (_req, res, next) => {
  try {
    await ensureSchemaInitialized();
    return next();
  } catch (err: any) {
    return res.status(503).json({
      error:
        'Database connection not configured or unreachable. Ensure DATABASE_URL is set in your environment variables.',
      details: err?.message,
    });
  }
});

app.use(attachAuthUser);

// Health endpoint verifying Neon Postgres and AI configuration
app.get('/api/health', async (_req, res) => {
  const db = await checkDatabaseHealth();
  res.status(db.connected ? 200 : 503).json({
    ok: db.connected,
    database: db,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/schoolworks', schoolworksRouter);
app.use('/api/study-guides', studyGuidesRouter);
app.use('/api/ai', aiRouter);
app.use('/api/workspace', workspaceRouter);

export default app;
