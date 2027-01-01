import { GoogleGenAI } from '@google/genai';

const MODEL_ID = 'gemini-helium';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({ apiKey });
}

function stripCodeFences(raw: string): string {
  let clean = raw.trim();
  if (clean.startsWith('```json')) {
    clean = clean.replace(/^```json\s*/, '').replace(/\s*```$/, '');
  } else if (clean.startsWith('```')) {
    clean = clean.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  return clean.trim();
}

function shuffleOptions<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface StudyGuideGenerationInput {
  title?: string;
  subject: string;
  topicOrText: string;
  depth: 'quick' | 'comprehensive' | 'deep';
  focusStyle: 'exam_prep' | 'concept_map' | 'clinical_applied' | 'active_recall';
  attachments?: { fileName: string; mimeType: string; base64: string }[];
}

export async function generateStudyGuideWithAI(input: StudyGuideGenerationInput): Promise<{
  guideData: any;
  modelUsed: string;
}> {
  const ai = getAiClient();

  const depthGuidance =
    input.depth === 'quick'
      ? 'Concise high-yield cram guide: 3–4 focused sections, 5 key terms, 4 flashcards, 4 self-check questions, and a 3-step rapid study plan.'
      : input.depth === 'deep'
        ? 'Deep mastery guide: 5–7 thorough sections with nuanced mechanisms and clinical/practical links, 8–10 key terms, 8 flashcards, 6 self-check questions, and a 5-step spaced study plan.'
        : 'Comprehensive balanced study guide: 4–5 clear sections, 6–8 key terms, 6 flashcards, 5 self-check questions, and a 4-step study plan.';

  const focusGuidance: Record<string, string> = {
    exam_prep: 'Optimize for high-yield exam readiness, distinguishing commonly confused concepts and highlighting frequently tested details.',
    concept_map: 'Organize ideas hierarchically, showing cause-and-effect relationships, comparisons, and mental models.',
    clinical_applied: 'Emphasize real-world/clinical applications, case reasoning, lab/diagnostic relevance, and problem-solving.',
    active_recall: 'Emphasize active recall prompts, crisp definitions, memory anchors, and challenging self-check questions.',
  };

  const promptText = `You are Bloomie AI, an elite academic study coach and curriculum designer.
Create a polished, accurate, structured study guide from the student's material below.

Subject / Course: ${input.subject}
Requested Title (if any): ${input.title || '(Generate an engaging, clear title)'}
Depth: ${input.depth} — ${depthGuidance}
Focus Style: ${input.focusStyle} — ${focusGuidance[input.focusStyle] || focusGuidance.exam_prep}

Student Source Material / Topic:
"""
${input.topicOrText.slice(0, 18000)}
"""

RULES:
- Write clean, clear academic prose without raw markdown asterisks (**) or hashtags (#).
- For selfCheckQuiz items, provide 4 distinct, plausible options and ensure correctAnswer matches one of the options verbatim.
- Make every flashcard genuinely useful for active recall (concise question/cue on front, crisp accurate answer on back).
- Return strictly valid JSON matching this exact schema:
{
  "title": "Clear Study Guide Title",
  "subtitle": "One-sentence scope description",
  "executiveSummary": "3-4 sentence high-level synthesis of the entire topic",
  "estimatedStudyMinutes": 30,
  "learningObjectives": ["Objective 1", "Objective 2", "Objective 3"],
  "sections": [
    {
      "heading": "Section Heading",
      "summary": "2-3 sentence clear overview of this section",
      "keyPoints": ["Key point 1", "Key point 2", "Key point 3"],
      "highYieldCallout": "Optional high-yield exam pearl or memory anchor"
    }
  ],
  "keyTerms": [
    { "term": "Term Name", "definition": "Precise, concise definition" }
  ],
  "formulasAndMechanisms": [
    { "name": "Formula / Pathway / Rule Name", "expression": "Concise expression or steps", "significance": "Why it matters" }
  ],
  "commonPitfalls": ["Common misconception or exam trap 1", "Trap 2"],
  "flashcards": [
    { "front": "Active recall question or prompt", "back": "Clear concise answer", "tag": "Topic tag" }
  ],
  "selfCheckQuiz": [
    {
      "question": "Rigorous multiple-choice question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Exact matching option string",
      "explanation": "Why this answer is correct"
    }
  ],
  "studyPlan": [
    { "step": "Step 1: Active Read & Map", "duration": "10 min", "focus": "What to do in this step" }
  ]
}

Return raw JSON only.`;

  // Build multimodal input if supported attachments (images or PDFs) are present
  const supportedMultimodal = (input.attachments || []).filter(
    (att) =>
      att.base64 &&
      (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')
  );

  let interactionInput: any = promptText;
  if (supportedMultimodal.length > 0) {
    interactionInput = [
      ...supportedMultimodal.slice(0, 3).map((att) => ({
        type: att.mimeType.startsWith('image/') ? 'image' : 'document',
        mime_type: att.mimeType,
        data: att.base64,
      })),
      { type: 'text', text: promptText },
    ];
  }

  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    input: interactionInput,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  const parsed = JSON.parse(stripCodeFences(rawText));

  // Shuffle self-check quiz options for fairness
  if (Array.isArray(parsed.selfCheckQuiz)) {
    parsed.selfCheckQuiz = parsed.selfCheckQuiz.map((q: any) => {
      if (Array.isArray(q.options) && q.options.length >= 2) {
        return {
          ...q,
          options: shuffleOptions(q.options),
        };
      }
      return q;
    });
  }

  return {
    guideData: {
      title: parsed.title || input.title || `${input.subject} Study Guide`,
      subtitle: parsed.subtitle || `AI-generated ${input.depth} study guide for ${input.subject}`,
      executiveSummary: parsed.executiveSummary || '',
      estimatedStudyMinutes: Number(parsed.estimatedStudyMinutes) || 25,
      learningObjectives: Array.isArray(parsed.learningObjectives) ? parsed.learningObjectives : [],
      sections: Array.isArray(parsed.sections) ? parsed.sections : [],
      keyTerms: Array.isArray(parsed.keyTerms) ? parsed.keyTerms : [],
      formulasAndMechanisms: Array.isArray(parsed.formulasAndMechanisms) ? parsed.formulasAndMechanisms : [],
      commonPitfalls: Array.isArray(parsed.commonPitfalls) ? parsed.commonPitfalls : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      selfCheckQuiz: Array.isArray(parsed.selfCheckQuiz) ? parsed.selfCheckQuiz : [],
      studyPlan: Array.isArray(parsed.studyPlan) ? parsed.studyPlan : [],
    },
    modelUsed: MODEL_ID,
  };
}

export async function generateReviewerWithAI(
  topicOrText: string,
  questionTypes: string[],
  questionCount: number
): Promise<{ notes: any[]; questions: any[]; modelUsed: string }> {
  const ai = getAiClient();
  const count = Math.max(5, Math.min(questionCount || 15, 25));

  const prompt = `You are Bloomie, an expert minimalist study reviewer designer.
Generate study notes and quiz questions based on the following topic or source material:
"""
${topicOrText.slice(0, 12000)}
"""

Requested Question Types: ${questionTypes.join(', ')}
Target Question Count: ${count}

IMPORTANT RULES:
1. For multiple_choice questions, provide 4 distinct plausible options.
2. Distribute the correct answer naturally across options A, B, C, and D.
3. Provide rigorous, accurate questions with concise explanations.
4. Do not use raw markdown asterisks (**) or hashtags (#) in note content.

Return strictly valid JSON matching this schema:
{
  "notes": [
    {
      "id": "note-1",
      "title": "Clear short concept title",
      "category": "Concept",
      "content": "Clear, concise, high-value study note explanation (2-4 sentences)",
      "importance": "high",
      "tags": ["tag1", "tag2"],
      "highlighted": true
    }
  ],
  "questions": [
    {
      "id": "q-1",
      "type": "multiple_choice",
      "question": "Question text here",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Exact correct answer string or string[] for enumeration",
      "explanation": "Clear educational explanation of why this is correct",
      "sampleEssayAnswer": "Sample ideal response (if essay type)",
      "points": 4
    }
  ]
}

Return raw JSON only.`;

  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  const parsed = JSON.parse(stripCodeFences(rawText));
  const sanitizedQuestions = (Array.isArray(parsed.questions) ? parsed.questions : []).map((q: any, idx: number) => {
    if (q.type === 'multiple_choice' && Array.isArray(q.options) && q.options.length >= 2) {
      return {
        ...q,
        id: q.id || `q-${Date.now()}-${idx + 1}`,
        options: shuffleOptions(q.options),
      };
    }
    return {
      ...q,
      id: q.id || `q-${Date.now()}-${idx + 1}`,
    };
  });

  const sanitizedNotes = (Array.isArray(parsed.notes) ? parsed.notes : []).map((n: any, idx: number) => ({
    ...n,
    id: n.id || `note-${Date.now()}-${idx + 1}`,
  }));

  return {
    notes: sanitizedNotes,
    questions: sanitizedQuestions,
    modelUsed: MODEL_ID,
  };
}
