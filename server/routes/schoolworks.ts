import { Router, Response } from 'express';
import { query } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from '../auth.ts';

export const schoolworksRouter = Router();

schoolworksRouter.use(requireAuth);

// GET /api/schoolworks — list metadata without heavy base64 payload (egress-optimized)
schoolworksRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, title, subject, category, file_name, mime_type, file_size, notes_preview,
              LENGTH(extracted_text) AS text_length,
              (file_data_base64 IS NOT NULL) AS has_file,
              created_at
       FROM schoolworks
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [req.user!.id]
    );

    const items = rows.map((r) => ({
      id: r.id,
      title: r.title,
      subject: r.subject,
      category: r.category,
      fileName: r.file_name,
      mimeType: r.mime_type,
      fileSize: r.file_size,
      notesPreview: r.notes_preview,
      textLength: Number(r.text_length || 0),
      hasFile: Boolean(r.has_file),
      createdAt: r.created_at,
    }));

    return res.status(200).json({ schoolworks: items });
  } catch (err) {
    console.error('[Schoolworks] List error:', err);
    return res.status(500).json({ error: 'Failed to load schoolworks.' });
  }
});

// GET /api/schoolworks/:id — get full schoolwork details including extracted text
schoolworksRouter.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, title, subject, category, file_name, mime_type, file_size, extracted_text, notes_preview,
              (file_data_base64 IS NOT NULL) AS has_file, created_at
       FROM schoolworks
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [req.params.id, req.user!.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Schoolwork not found.' });
    }
    const r = rows[0];
    return res.status(200).json({
      schoolwork: {
        id: r.id,
        title: r.title,
        subject: r.subject,
        category: r.category,
        fileName: r.file_name,
        mimeType: r.mime_type,
        fileSize: r.file_size,
        extractedText: r.extracted_text,
        notesPreview: r.notes_preview,
        hasFile: Boolean(r.has_file),
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    console.error('[Schoolworks] Detail error:', err);
    return res.status(500).json({ error: 'Failed to load schoolwork.' });
  }
});

// GET /api/schoolworks/:id/download — download original uploaded file
schoolworksRouter.get('/:id/download', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT file_name, mime_type, file_data_base64, extracted_text
       FROM schoolworks
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [req.params.id, req.user!.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Schoolwork not found.' });
    }
    const r = rows[0];
    const safeName = String(r.file_name || 'schoolwork.txt').replace(/[^\w.\- ()]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Content-Type', r.mime_type || 'application/octet-stream');

    if (r.file_data_base64) {
      return res.send(Buffer.from(r.file_data_base64, 'base64'));
    }
    return res.send(r.extracted_text || '');
  } catch (err) {
    console.error('[Schoolworks] Download error:', err);
    return res.status(500).json({ error: 'Failed to download file.' });
  }
});

// POST /api/schoolworks — upload a new schoolwork file or note
schoolworksRouter.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const title = String(req.body?.title || '').trim();
    const subject = String(req.body?.subject || 'General').trim() || 'General';
    const category = String(req.body?.category || 'Lecture Notes').trim() || 'Lecture Notes';
    const fileName = String(req.body?.fileName || `${title || 'schoolwork'}.txt`).trim();
    const mimeType = String(req.body?.mimeType || 'text/plain').trim();
    const fileSize = Number(req.body?.fileSize || 0);
    const extractedText = String(req.body?.extractedText || '').trim();
    const fileDataBase64 = req.body?.fileDataBase64 ? String(req.body.fileDataBase64) : null;

    if (!title) {
      return res.status(400).json({ error: 'Please provide a title for this schoolwork.' });
    }
    if (fileSize > 8 * 1024 * 1024) {
      return res.status(413).json({ error: 'File exceeds the 8 MB upload limit.' });
    }

    const notesPreview = extractedText
      ? extractedText.replace(/\s+/g, ' ').slice(0, 240)
      : `Uploaded ${fileName} (${mimeType})`;

    const { rows } = await query(
      `INSERT INTO schoolworks (user_id, title, subject, category, file_name, mime_type, file_size, extracted_text, file_data_base64, notes_preview)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, title, subject, category, file_name, mime_type, file_size, notes_preview,
                 LENGTH(extracted_text) AS text_length,
                 (file_data_base64 IS NOT NULL) AS has_file,
                 created_at`,
      [
        req.user!.id,
        title,
        subject,
        category,
        fileName,
        mimeType,
        fileSize || Buffer.byteLength(extractedText, 'utf8'),
        extractedText,
        fileDataBase64,
        notesPreview,
      ]
    );

    const r = rows[0];
    return res.status(201).json({
      schoolwork: {
        id: r.id,
        title: r.title,
        subject: r.subject,
        category: r.category,
        fileName: r.file_name,
        mimeType: r.mime_type,
        fileSize: r.file_size,
        notesPreview: r.notes_preview,
        textLength: Number(r.text_length || 0),
        hasFile: Boolean(r.has_file),
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    console.error('[Schoolworks] Upload error:', err);
    return res.status(500).json({ error: 'Failed to save uploaded schoolwork.' });
  }
});

// DELETE /api/schoolworks/:id — delete a schoolwork
schoolworksRouter.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await query(
      'DELETE FROM schoolworks WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: 'Schoolwork not found.' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[Schoolworks] Delete error:', err);
    return res.status(500).json({ error: 'Failed to delete schoolwork.' });
  }
});
