import { Router, Response } from 'express';
import { query } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from '../auth.ts';

export const workspaceRouter = Router();

workspaceRouter.use(requireAuth);

// GET /api/workspace — fetch user's saved exams & theme preference
workspaceRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { rows } = await query(
      'SELECT exams_json, theme_id, updated_at FROM user_workspaces WHERE user_id = $1 LIMIT 1',
      [req.user!.id]
    );
    if (rows.length === 0) {
      return res.status(200).json({ hasWorkspace: false, exams: null, themeId: null });
    }
    return res.status(200).json({
      hasWorkspace: true,
      exams: rows[0].exams_json,
      themeId: rows[0].theme_id,
      updatedAt: rows[0].updated_at,
    });
  } catch (err) {
    console.error('[Workspace] Load error:', err);
    return res.status(500).json({ error: 'Failed to load workspace.' });
  }
});

// PUT /api/workspace — persist user's exams & theme preference to Neon Postgres
workspaceRouter.put('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const exams = req.body?.exams;
    const themeId = String(req.body?.themeId || 'pink');

    if (!Array.isArray(exams)) {
      return res.status(400).json({ error: 'Invalid exams payload.' });
    }

    await query(
      `INSERT INTO user_workspaces (user_id, exams_json, theme_id, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET exams_json = EXCLUDED.exams_json, theme_id = EXCLUDED.theme_id, updated_at = NOW()`,
      [req.user!.id, JSON.stringify(exams), themeId]
    );

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[Workspace] Save error:', err);
    return res.status(500).json({ error: 'Failed to save workspace.' });
  }
});
