import { Router, Response } from 'express';
import { query } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from '../auth.ts';
import { generateStudyGuideWithAI, generateReviewerWithAI } from '../ai.ts';

export const studyGuidesRouter = Router();
export const aiRouter = Router();

studyGuidesRouter.use(requireAuth);
aiRouter.use(requireAuth);

function mapStudyGuideRow(r: any) {
  return {
    id: r.id,
    title: r.title,
    subject: r.subject,
    depth: r.depth,
    focusStyle: r.focus_style,
    sourceSchoolworkIds: r.source_schoolwork_ids || [],
    guideData: r.guide_data,
    modelUsed: r.model_used,
    createdAt: r.created_at,
  };
}

// GET /api/study-guides — list saved AI study guides for logged-in user
studyGuidesRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, title, subject, depth, focus_style, source_schoolwork_ids, guide_data, model_used, created_at
       FROM study_guides
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user!.id]
    );
    return res.status(200).json({ studyGuides: rows.map(mapStudyGuideRow) });
  } catch (err) {
    console.error('[StudyGuides] List error:', err);
    return res.status(500).json({ error: 'Failed to load study guides.' });
  }
});

// GET /api/study-guides/:id — get a single study guide
studyGuidesRouter.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, title, subject, depth, focus_style, source_schoolwork_ids, guide_data, model_used, created_at
       FROM study_guides
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [req.params.id, req.user!.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Study guide not found.' });
    }
    return res.status(200).json({ studyGuide: mapStudyGuideRow(rows[0]) });
  } catch (err) {
    console.error('[StudyGuides] Detail error:', err);
    return res.status(500).json({ error: 'Failed to load study guide.' });
  }
});

// DELETE /api/study-guides/:id — remove a saved study guide
studyGuidesRouter.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await query(
      'DELETE FROM study_guides WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: 'Study guide not found.' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[StudyGuides] Delete error:', err);
    return res.status(500).json({ error: 'Failed to delete study guide.' });
  }
});

// POST /api/ai/study-guide — generate an AI study guide from schoolworks and/or text/topic and save to Neon
aiRouter.post('/study-guide', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const title = String(req.body?.title || '').trim();
    const subject = String(req.body?.subject || 'General').trim() || 'General';
    const topicOrText = String(req.body?.topicOrText || '').trim();
    const schoolworkIds: string[] = Array.isArray(req.body?.schoolworkIds) ? req.body.schoolworkIds : [];
    const depth = (['quick', 'comprehensive', 'deep'].includes(req.body?.depth)
      ? req.body.depth
      : 'comprehensive') as 'quick' | 'comprehensive' | 'deep';
    const focusStyle = (['exam_prep', 'concept_map', 'clinical_applied', 'active_recall'].includes(req.body?.focusStyle)
      ? req.body.focusStyle
      : 'exam_prep') as 'exam_prep' | 'concept_map' | 'clinical_applied' | 'active_recall';

    let combinedText = topicOrText;
    const attachments: { fileName: string; mimeType: string; base64: string }[] = [];

    if (schoolworkIds.length > 0) {
      const { rows } = await query(
        `SELECT id, title, subject, category, file_name, mime_type, extracted_text, file_data_base64
         FROM schoolworks
         WHERE user_id = $1 AND id = ANY($2::uuid[])`,
        [req.user!.id, schoolworkIds]
      );

      for (const sw of rows) {
        if (sw.extracted_text) {
          combinedText += `\n\n=== Uploaded Schoolwork: ${sw.title} (${sw.category} - ${sw.subject}) ===\n${sw.extracted_text}`;
        } else {
          combinedText += `\n\n=== Uploaded Schoolwork File: ${sw.title} (${sw.file_name}) ===`;
        }
        if (sw.file_data_base64 && (sw.mime_type?.startsWith('image/') || sw.mime_type === 'application/pdf')) {
          attachments.push({
            fileName: sw.file_name,
            mimeType: sw.mime_type,
            base64: sw.file_data_base64,
          });
        }
      }
    }

    if (!combinedText.trim() && attachments.length === 0) {
      return res.status(400).json({
        error: 'Please select at least one uploaded schoolwork or enter a topic/notes to generate a study guide.',
      });
    }

    const { guideData, modelUsed } = await generateStudyGuideWithAI({
      title,
      subject,
      topicOrText: combinedText.trim(),
      depth,
      focusStyle,
      attachments,
    });

    const finalTitle = title || guideData.title || `${subject} Study Guide`;

    const { rows } = await query(
      `INSERT INTO study_guides (user_id, title, subject, depth, focus_style, source_schoolwork_ids, guide_data, model_used)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)
       RETURNING id, title, subject, depth, focus_style, source_schoolwork_ids, guide_data, model_used, created_at`,
      [
        req.user!.id,
        finalTitle,
        subject,
        depth,
        focusStyle,
        JSON.stringify(schoolworkIds),
        JSON.stringify(guideData),
        modelUsed,
      ]
    );

    return res.status(201).json({ studyGuide: mapStudyGuideRow(rows[0]) });
  } catch (err: any) {
    console.error('[AI] Study guide generation error:', err);
    return res.status(500).json({
      error: err?.message || 'Failed to generate AI study guide. Please try again.',
    });
  }
});

// POST /api/ai/reviewer — generate notes + quiz questions for AddSourceModal
aiRouter.post('/reviewer', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const topicOrText = String(req.body?.topicOrText || '').trim();
    const questionTypes: string[] = Array.isArray(req.body?.questionTypes)
      ? req.body.questionTypes
      : ['multiple_choice', 'identification'];
    const questionCount = Number(req.body?.questionCount || 15);

    if (!topicOrText) {
      return res.status(400).json({ error: 'Please provide source material or a topic.' });
    }

    const result = await generateReviewerWithAI(topicOrText, questionTypes, questionCount);
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[AI] Reviewer generation error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to generate reviewer with AI.' });
  }
});
