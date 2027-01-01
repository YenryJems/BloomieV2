import './env.ts';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { app, ensureSchemaInitialized } from './app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3001);

// Serve built frontend if dist/ exists (local full-stack mode)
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
    await ensureSchemaInitialized();
  } catch (err: any) {
    console.error('[Server] Database schema initialization warning:', err?.message || err);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Bloomie Server] Running on http://localhost:${PORT}`);
  });
}

start();
