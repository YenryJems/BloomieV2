import './env.ts';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { initDatabaseSchema, checkDatabaseHealth } from './db.ts';
import { attachAuthUser, authRouter } from './auth.ts';
import { schoolworksRouter } from './routes/schoolworks.ts';
import { studyGuidesRouter, aiRouter } from './routes/studyGuides.ts';
import { workspaceRouter } from './routes/workspace.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(express.json({ limit: '14mb' }));
app.use(express.urlencoded({ extended: true, limit: '14mb' }));
app.use(cookieParser());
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

// Serve built frontend if dist/ exists
const distDir = path.join(rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

async function start() {
  try {
    await initDatabaseSchema();
  } catch (err: any) {
    console.error('[Server] Database schema initialization warning:', err?.message || err);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Bloomie Server] Running on http://localhost:${PORT}`);
  });
}

start();
