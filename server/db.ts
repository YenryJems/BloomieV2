import { Pool, PoolClient } from 'pg';

let _pool: Pool | null = null;

function getPooledUrl(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL
  );
}

function getDirectUrl(): string | undefined {
  return (
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    getPooledUrl()
  );
}

export function getPool(): Pool {
  if (!_pool) {
    const pooledUrl = getPooledUrl();
    if (!pooledUrl) {
      throw new Error('DATABASE_URL is not configured in environment variables.');
    }
    _pool = new Pool({
      connectionString: pooledUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      ssl: !pooledUrl.includes('localhost') ? { rejectUnauthorized: false } : undefined,
    });
    _pool.on('error', (err) => {
      console.error('[DB] Unexpected idle client error:', err.message);
    });
  }
  return _pool;
}

export async function query<T = any>(text: string, params?: any[]): Promise<{ rows: T[]; rowCount: number | null }> {
  const result = await getPool().query(text, params);
  return { rows: result.rows as T[], rowCount: result.rowCount };
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Initialize Lakebase Postgres schema using the direct (unpooled) connection
 * per Neon best practices for DDL/migrations.
 */
export async function initDatabaseSchema(): Promise<void> {
  const directUrl = getDirectUrl();
  if (!directUrl) {
    throw new Error('DATABASE_URL or DATABASE_URL_UNPOOLED must be configured.');
  }

  const migrationPool = new Pool({
    connectionString: directUrl,
    max: 1,
    connectionTimeoutMillis: 15_000,
    ssl: !directUrl.includes('localhost') ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await migrationPool.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;

      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        avatar_color TEXT NOT NULL DEFAULT '#EE5D7E',
        email_verified BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

      CREATE TABLE IF NOT EXISTS email_otps (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL,
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        purpose TEXT NOT NULL DEFAULT 'login_otp',
        code_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at TIMESTAMPTZ NOT NULL,
        consumed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_email_otps_lookup ON email_otps(email, purpose, created_at DESC);

      CREATE TABLE IF NOT EXISTS sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        remember_me BOOLEAN NOT NULL DEFAULT TRUE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS schoolworks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        subject TEXT NOT NULL DEFAULT 'General',
        category TEXT NOT NULL DEFAULT 'Lecture Notes',
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL DEFAULT 'text/plain',
        file_size INTEGER NOT NULL DEFAULT 0,
        extracted_text TEXT NOT NULL DEFAULT '',
        file_data_base64 TEXT,
        notes_preview TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_schoolworks_user_created ON schoolworks(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS study_guides (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        subject TEXT NOT NULL DEFAULT 'General',
        depth TEXT NOT NULL DEFAULT 'comprehensive',
        focus_style TEXT NOT NULL DEFAULT 'exam_prep',
        source_schoolwork_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        guide_data JSONB NOT NULL,
        model_used TEXT NOT NULL DEFAULT 'gemini',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_study_guides_user_created ON study_guides(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS user_workspaces (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        exams_json JSONB NOT NULL,
        theme_id TEXT NOT NULL DEFAULT 'pink',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await migrationPool.query(`DELETE FROM sessions WHERE expires_at < NOW();`);
    console.log('[DB] Lakebase Postgres schema initialized successfully.');
  } finally {
    await migrationPool.end();
  }
}

export async function checkDatabaseHealth(): Promise<{ connected: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await getPool().query('SELECT 1');
    return { connected: true, latencyMs: Date.now() - start };
  } catch (err: any) {
    return { connected: false, latencyMs: Date.now() - start, error: err?.message || 'Unknown DB error' };
  }
}
