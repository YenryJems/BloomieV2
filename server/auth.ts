import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { query } from './db.ts';
import { sendOtpEmail } from './mailer.ts';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
}

const SESSION_COOKIE_NAME = 'bloomie_session';
const SHORT_SESSION_DAYS = 1;
const REMEMBER_SESSION_DAYS = 30;
const OTP_EXPIRY_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const AVATAR_COLORS = ['#EE5D7E', '#9061F9', '#3B82F6', '#D97706', '#0D9488', '#E11D48', '#7C3AED'];

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateSixDigitOtp(): string {
  const num = crypto.randomInt(0, 1_000_000);
  return String(num).padStart(6, '0');
}

function setSessionCookie(res: Response, token: string, rememberMe: boolean) {
  const maxAgeMs = (rememberMe ? REMEMBER_SESSION_DAYS : SHORT_SESSION_DAYS) * 24 * 60 * 60 * 1000;
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.FORCE_INSECURE_COOKIE !== 'true',
    path: '/',
    maxAge: maxAgeMs,
  });
}

async function createSession(userId: string, rememberMe: boolean): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const days = rememberMe ? REMEMBER_SESSION_DAYS : SHORT_SESSION_DAYS;
  await query(
    `INSERT INTO sessions (user_id, token_hash, remember_me, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4 || ' days')::interval)`,
    [userId, tokenHash, rememberMe, String(days)]
  );
  return rawToken;
}

async function issueEmailOtp(
  email: string,
  userId: string,
  purpose: 'verify_email' | 'login_otp',
  recipientName?: string
) {
  const code = generateSixDigitOtp();
  const codeHash = hashToken(`${email}:${purpose}:${code}`);

  // Invalidate any previous unconsumed OTPs for this email & purpose
  await query(
    `UPDATE email_otps SET consumed_at = NOW()
     WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL`,
    [email, purpose]
  );

  await query(
    `INSERT INTO email_otps (email, user_id, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + ($5 || ' minutes')::interval)`,
    [email, userId, purpose, codeHash, String(OTP_EXPIRY_MINUTES)]
  );

  return sendOtpEmail({ to: email, code, purpose, recipientName });
}

function mapUserRow(row: any): AuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarColor: row.avatar_color,
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export async function attachAuthUser(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      return next();
    }
    const tokenHash = hashToken(token);
    const { rows } = await query(
      `SELECT u.id, u.email, u.name, u.avatar_color, u.email_verified, u.created_at, u.last_login_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash]
    );
    if (rows.length > 0) {
      req.user = mapUserRow(rows[0]);
      req.sessionTokenHash = tokenHash;
    }
  } catch (err) {
    console.error('[Auth] Session lookup error:', err);
  }
  return next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  return next();
}

export const authRouter = Router();

// GET /api/auth/me — returns currently remembered logged-in user
authRouter.get('/me', (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(200).json({ authenticated: false, user: null });
  }
  return res.status(200).json({ authenticated: true, user: req.user });
});

// POST /api/auth/register — create account & send 6-digit email verification code
authRouter.post('/register', async (req: Request, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await query('SELECT id, email_verified, name FROM users WHERE email = $1 LIMIT 1', [email]);
    if (existing.rows.length > 0) {
      if (!existing.rows[0].email_verified) {
        const delivery = await issueEmailOtp(email, existing.rows[0].id, 'verify_email', existing.rows[0].name);
        return res.status(200).json({
          authenticated: false,
          requiresVerification: true,
          purpose: 'verify_email',
          email,
          deliveryMode: delivery.deliveryMode,
          devPreviewCode: delivery.devPreviewCode,
        });
      }
      return res.status(409).json({ error: 'An account with this email already exists. Try signing in instead.' });
    }

    const passwordHash = hashPassword(password);
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const { rows } = await query(
      `INSERT INTO users (email, name, password_hash, avatar_color, email_verified)
       VALUES ($1, $2, $3, $4, FALSE)
       RETURNING id, email, name, avatar_color, email_verified, created_at, last_login_at`,
      [email, name, passwordHash, avatarColor]
    );

    const userRow = rows[0];
    const delivery = await issueEmailOtp(email, userRow.id, 'verify_email', userRow.name);

    return res.status(201).json({
      authenticated: false,
      requiresVerification: true,
      purpose: 'verify_email',
      email,
      deliveryMode: delivery.deliveryMode,
      devPreviewCode: delivery.devPreviewCode,
    });
  } catch (err: any) {
    console.error('[Auth] Register error:', err);
    return res.status(500).json({ error: err?.message || 'Could not create account. Please try again.' });
  }
});

// POST /api/auth/login — verify credentials; require email verification if not yet verified
authRouter.post('/login', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rememberMe = req.body?.rememberMe !== false;

    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter both your email and password.' });
    }

    const { rows } = await query(
      `SELECT id, email, name, password_hash, avatar_color, email_verified, created_at, last_login_at
       FROM users WHERE email = $1 LIMIT 1`,
      [email]
    );

    if (rows.length === 0 || !verifyPassword(password, rows[0].password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password. Please check your credentials.' });
    }

    const userRow = rows[0];

    if (!userRow.email_verified) {
      const delivery = await issueEmailOtp(email, userRow.id, 'verify_email', userRow.name);
      return res.status(200).json({
        authenticated: false,
        requiresVerification: true,
        purpose: 'verify_email',
        email,
        deliveryMode: delivery.deliveryMode,
        devPreviewCode: delivery.devPreviewCode,
      });
    }

    await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [userRow.id]);
    const token = await createSession(userRow.id, rememberMe);
    setSessionCookie(res, token, rememberMe);

    return res.status(200).json({
      authenticated: true,
      user: mapUserRow({ ...userRow, last_login_at: new Date().toISOString() }),
    });
  } catch (err: any) {
    console.error('[Auth] Login error:', err);
    return res.status(500).json({ error: err?.message || 'Could not sign in right now. Please try again.' });
  }
});

// POST /api/auth/email/send-code — send a 6-digit email authenticator code (for passwordless sign-in or resend)
authRouter.post('/email/send-code', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const purpose: 'verify_email' | 'login_otp' =
      req.body?.purpose === 'verify_email' ? 'verify_email' : 'login_otp';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const { rows } = await query(
      'SELECT id, name, email_verified FROM users WHERE email = $1 LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        error: 'No Bloomie account found for this email. Create an account first.',
      });
    }

    // Simple 20-second resend cooldown
    const recent = await query(
      `SELECT created_at FROM email_otps
       WHERE email = $1 AND purpose = $2 AND created_at > NOW() - INTERVAL '20 seconds'
       ORDER BY created_at DESC LIMIT 1`,
      [email, purpose]
    );
    if (recent.rows.length > 0) {
      return res.status(429).json({
        error: 'Please wait a few seconds before requesting another code.',
      });
    }

    const delivery = await issueEmailOtp(email, rows[0].id, purpose, rows[0].name);
    return res.status(200).json({
      sent: true,
      email,
      purpose,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      deliveryMode: delivery.deliveryMode,
      devPreviewCode: delivery.devPreviewCode,
    });
  } catch (err: any) {
    console.error('[Auth] Send OTP error:', err);
    return res.status(500).json({ error: err?.message || 'Could not send email code.' });
  }
});

// POST /api/auth/email/verify-code — verify 6-digit email authenticator code & sign in
authRouter.post('/email/verify-code', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').replace(/\s+/g, '');
    const purpose: 'verify_email' | 'login_otp' =
      req.body?.purpose === 'verify_email' ? 'verify_email' : 'login_otp';
    const rememberMe = req.body?.rememberMe !== false;

    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    }

    const { rows } = await query(
      `SELECT id, user_id, code_hash, attempts, expires_at
       FROM email_otps
       WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [email, purpose]
    );

    if (rows.length === 0) {
      return res.status(400).json({ error: 'No active verification code found. Request a new code.' });
    }

    const otpRow = rows[0];
    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      await query('UPDATE email_otps SET consumed_at = NOW() WHERE id = $1', [otpRow.id]);
      return res.status(400).json({ error: 'This code has expired. Please request a new code.' });
    }

    if (otpRow.attempts >= OTP_MAX_ATTEMPTS) {
      await query('UPDATE email_otps SET consumed_at = NOW() WHERE id = $1', [otpRow.id]);
      return res.status(429).json({ error: 'Too many incorrect attempts. Please request a new code.' });
    }

    const expectedHash = hashToken(`${email}:${purpose}:${code}`);
    const match =
      expectedHash.length === otpRow.code_hash.length &&
      crypto.timingSafeEqual(Buffer.from(expectedHash, 'hex'), Buffer.from(otpRow.code_hash, 'hex'));

    if (!match) {
      await query('UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1', [otpRow.id]);
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (otpRow.attempts + 1));
      return res.status(401).json({
        error: `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    // Consume OTP and mark email verified + update last login
    await query('UPDATE email_otps SET consumed_at = NOW() WHERE id = $1', [otpRow.id]);
    const userUpdate = await query(
      `UPDATE users SET email_verified = TRUE, last_login_at = NOW()
       WHERE id = $1
       RETURNING id, email, name, avatar_color, email_verified, created_at, last_login_at`,
      [otpRow.user_id]
    );

    const user = mapUserRow(userUpdate.rows[0]);
    const token = await createSession(user.id, rememberMe);
    setSessionCookie(res, token, rememberMe);

    return res.status(200).json({ authenticated: true, user });
  } catch (err: any) {
    console.error('[Auth] Verify OTP error:', err);
    return res.status(500).json({ error: 'Failed to verify code. Please try again.' });
  }
});

// POST /api/auth/logout — revoke session & clear cookie
authRouter.post('/logout', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.sessionTokenHash) {
      await query('DELETE FROM sessions WHERE token_hash = $1', [req.sessionTokenHash]);
    }
  } catch (err) {
    console.error('[Auth] Logout error:', err);
  }
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  return res.status(200).json({ ok: true });
});

// PATCH /api/auth/profile — update display name or avatar color
authRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const avatarColor = req.body?.avatarColor ? String(req.body.avatarColor) : req.user!.avatarColor;
    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    const { rows } = await query(
      `UPDATE users SET name = $1, avatar_color = $2 WHERE id = $3
       RETURNING id, email, name, avatar_color, email_verified, created_at, last_login_at`,
      [name, avatarColor, req.user!.id]
    );
    return res.status(200).json({ user: mapUserRow(rows[0]) });
  } catch (err) {
    console.error('[Auth] Profile update error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});
