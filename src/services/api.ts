import { Exam, NoteItem, QuizQuestion, QuestionType } from '../types';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthResponse {
  authenticated: boolean;
  user?: AuthUser | null;
  requiresVerification?: boolean;
  purpose?: 'verify_email' | 'login_otp';
  email?: string;
  deliveryMode?: 'gmail' | 'resend' | 'preview';
  devPreviewCode?: string;
}

export interface SchoolworkItem {
  id: string;
  title: string;
  subject: string;
  category: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  notesPreview: string;
  extractedText?: string;
  textLength?: number;
  hasFile: boolean;
  createdAt: string;
}

export interface StudyGuideSection {
  heading: string;
  summary: string;
  keyPoints: string[];
  highYieldCallout?: string;
}

export interface StudyGuideFlashcard {
  front: string;
  back: string;
  tag?: string;
}

export interface StudyGuideQuizItem {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface StudyGuideData {
  title: string;
  subtitle: string;
  executiveSummary: string;
  estimatedStudyMinutes: number;
  learningObjectives: string[];
  sections: StudyGuideSection[];
  keyTerms: { term: string; definition: string }[];
  formulasAndMechanisms: { name: string; expression: string; significance: string }[];
  commonPitfalls: string[];
  flashcards: StudyGuideFlashcard[];
  selfCheckQuiz: StudyGuideQuizItem[];
  studyPlan: { step: string; duration: string; focus: string }[];
}

export interface SavedStudyGuide {
  id: string;
  title: string;
  subject: string;
  depth: 'quick' | 'comprehensive' | 'deep';
  focusStyle: 'exam_prep' | 'concept_map' | 'clinical_applied' | 'active_recall';
  sourceSchoolworkIds: string[];
  guideData: StudyGuideData;
  modelUsed: string;
  createdAt: string;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message = typeof data === 'object' && data?.error ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const authApi = {
  me: () => apiFetch<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/me'),
  login: (payload: { email: string; password: string; rememberMe: boolean }) =>
    apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: { name: string; email: string; password: string; rememberMe: boolean }) =>
    apiFetch<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendEmailCode: (payload: { email: string; purpose: 'verify_email' | 'login_otp' }) =>
    apiFetch<{
      sent: boolean;
      email: string;
      purpose: 'verify_email' | 'login_otp';
      expiresInMinutes: number;
      deliveryMode: 'gmail' | 'resend' | 'preview';
      devPreviewCode?: string;
    }>('/api/auth/email/send-code', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyEmailCode: (payload: {
    email: string;
    code: string;
    purpose: 'verify_email' | 'login_otp';
    rememberMe: boolean;
  }) =>
    apiFetch<{ authenticated: boolean; user: AuthUser }>('/api/auth/email/verify-code', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  updateProfile: (payload: { name: string; avatarColor?: string }) =>
    apiFetch<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const schoolworksApi = {
  list: () => apiFetch<{ schoolworks: SchoolworkItem[] }>('/api/schoolworks'),
  get: (id: string) => apiFetch<{ schoolwork: SchoolworkItem }>(`/api/schoolworks/${id}`),
  upload: (payload: {
    title: string;
    subject: string;
    category: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    extractedText: string;
    fileDataBase64?: string | null;
  }) =>
    apiFetch<{ schoolwork: SchoolworkItem }>('/api/schoolworks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  remove: (id: string) => apiFetch<{ ok: boolean }>(`/api/schoolworks/${id}`, { method: 'DELETE' }),
  downloadUrl: (id: string) => `/api/schoolworks/${id}/download`,
};

export const studyGuidesApi = {
  list: () => apiFetch<{ studyGuides: SavedStudyGuide[] }>('/api/study-guides'),
  get: (id: string) => apiFetch<{ studyGuide: SavedStudyGuide }>(`/api/study-guides/${id}`),
  generate: (payload: {
    title?: string;
    subject: string;
    topicOrText?: string;
    schoolworkIds?: string[];
    depth: 'quick' | 'comprehensive' | 'deep';
    focusStyle: 'exam_prep' | 'concept_map' | 'clinical_applied' | 'active_recall';
  }) =>
    apiFetch<{ studyGuide: SavedStudyGuide }>('/api/ai/study-guide', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateReviewer: (payload: {
    topicOrText: string;
    questionTypes: QuestionType[];
    questionCount: number;
  }) =>
    apiFetch<{ notes: NoteItem[]; questions: QuizQuestion[]; modelUsed?: string }>('/api/ai/reviewer', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  remove: (id: string) => apiFetch<{ ok: boolean }>(`/api/study-guides/${id}`, { method: 'DELETE' }),
};

export const workspaceApi = {
  load: () => apiFetch<{ hasWorkspace: boolean; exams: Exam[] | null; themeId: string | null }>('/api/workspace'),
  save: (payload: { exams: Exam[]; themeId: string }) =>
    apiFetch<{ ok: boolean }>('/api/workspace', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
