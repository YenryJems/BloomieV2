import React, { useState, useRef } from 'react';
import {
  Sparkles,
  BookOpen,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Layers,
  HelpCircle,
  Download,
  Printer,
  Trash2,
  Loader2,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  FileText,
  AlertCircle,
  Lightbulb,
  Upload,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Award,
} from 'lucide-react';
import { useFlowerTheme } from '../context/ThemeContext';
import {
  schoolworksApi,
  studyGuidesApi,
  SavedStudyGuide,
  SchoolworkItem,
  StudyGuideData,
} from '../services/api';
import { formatScientificText } from '../utils/textFormatter';

interface StudyGuideGeneratorViewProps {
  schoolworks: SchoolworkItem[];
  studyGuides: SavedStudyGuide[];
  isLoadingGuides: boolean;
  onRefreshSchoolworks: () => Promise<void>;
  onRefreshGuides: () => Promise<void>;
  onSaveAsExamReviewer?: (guide: SavedStudyGuide) => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => resolve('');
    reader.readAsText(file);
  });
}

function buildMarkdownExport(guide: SavedStudyGuide): string {
  const g = guide.guideData;
  const lines: string[] = [
    `# ${g.title}`,
    `> ${g.subtitle}`,
    '',
    `**Subject:** ${guide.subject} | **Est. Study Time:** ${g.estimatedStudyMinutes} min`,
    '',
    '## Executive Summary',
    g.executiveSummary,
    '',
  ];

  if (g.learningObjectives?.length) {
    lines.push('## Learning Objectives');
    g.learningObjectives.forEach((o) => lines.push(`- ${o}`));
    lines.push('');
  }

  if (g.sections?.length) {
    lines.push('## Study Notes');
    g.sections.forEach((s, idx) => {
      lines.push(`### ${idx + 1}. ${s.heading}`);
      lines.push(s.summary);
      s.keyPoints?.forEach((p) => lines.push(`- ${p}`));
      if (s.highYieldCallout) lines.push(`> **High-Yield Pearl:** ${s.highYieldCallout}`);
      lines.push('');
    });
  }

  if (g.keyTerms?.length) {
    lines.push('## Key Terms & Definitions');
    g.keyTerms.forEach((t) => lines.push(`- **${t.term}**: ${t.definition}`));
    lines.push('');
  }

  if (g.formulasAndMechanisms?.length) {
    lines.push('## Formulas, Pathways & Mechanisms');
    g.formulasAndMechanisms.forEach((f) =>
      lines.push(`- **${f.name}** — \`${f.expression}\` (${f.significance})`)
    );
    lines.push('');
  }

  if (g.flashcards?.length) {
    lines.push('## Flashcards');
    g.flashcards.forEach((fc, i) => {
      lines.push(`${i + 1}. **Q:** ${fc.front}`);
      lines.push(`   **A:** ${fc.back}`);
    });
    lines.push('');
  }

  return lines.join('\n');
}

export const StudyGuideGeneratorView: React.FC<StudyGuideGeneratorViewProps> = ({
  schoolworks,
  studyGuides,
  isLoadingGuides,
  onRefreshSchoolworks,
  onRefreshGuides,
  onSaveAsExamReviewer,
}) => {
  const { theme } = useFlowerTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Effortless 1-step upload state
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const [pastedText, setPastedText] = useState('');

  // Optional collapsed customization
  const [showOptions, setShowOptions] = useState(false);
  const [subject, setSubject] = useState('');
  const [depth, setDepth] = useState<'quick' | 'comprehensive' | 'deep'>('comprehensive');
  const [focusStyle, setFocusStyle] = useState<'exam_prep' | 'concept_map' | 'clinical_applied' | 'active_recall'>('exam_prep');

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState('');

  // Active Guide Reader State
  const [activeGuide, setActiveGuide] = useState<SavedStudyGuide | null>(null);
  const [readerTab, setReaderTab] = useState<'notes' | 'flashcards' | 'exam'>('notes');
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [exportedToWorkspace, setExportedToWorkspace] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const openGeneratedGuide = (guide: SavedStudyGuide) => {
    setActiveGuide(guide);
    setReaderTab('notes');
    setCardIndex(0);
    setCardFlipped(false);
    setQuizAnswers({});
    setExportedToWorkspace(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ONE-STEP MAGIC: Pick/drop a file -> automatically uploads to Neon & generates Notes + Practice Exam
  const handleInstantFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('File is too large. Please upload a file up to 8 MB.');
      return;
    }

    setError('');
    setIsProcessing(true);

    try {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Study Material';
      const inferredSubject = subject.trim() || cleanName.slice(0, 40);

      setStatusText(`Uploading "${file.name}"...`);

      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|md|markdown|csv|json|xml|html)$/i.test(file.name);

      const [extractedText, fileDataBase64] = await Promise.all([
        isTextLike ? readFileAsText(file) : Promise.resolve(''),
        readFileAsBase64(file),
      ]);

      const uploaded = await schoolworksApi.upload({
        title: cleanName,
        subject: inferredSubject,
        category: 'Lecture Notes',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        extractedText: extractedText.slice(0, 120_000),
        fileDataBase64,
      });

      setStatusText('Building your study notes, flashcards & practice exam with AI...');

      const generated = await studyGuidesApi.generate({
        title: cleanName,
        subject: inferredSubject,
        schoolworkIds: [uploaded.schoolwork.id],
        depth,
        focusStyle,
      });

      if (fileInputRef.current) fileInputRef.current.value = '';
      await Promise.all([onRefreshSchoolworks(), onRefreshGuides()]);
      openGeneratedGuide(generated.studyGuide);
    } catch (err: any) {
      setError(err?.message || 'Could not process your file. Please try again.');
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  // ONE-STEP PASTE / TOPIC -> automatically generates Notes + Practice Exam
  const handlePasteGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = pastedText.trim();
    if (!text) {
      setError('Paste your notes or type a topic first.');
      return;
    }

    setError('');
    setIsProcessing(true);
    setStatusText('Building your study notes, flashcards & practice exam with AI...');

    try {
      const inferredSubject = subject.trim() || text.split(/[\n.]/)[0].slice(0, 42).trim() || 'Study Guide';
      const generated = await studyGuidesApi.generate({
        subject: inferredSubject,
        topicOrText: text,
        depth,
        focusStyle,
      });

      setPastedText('');
      await onRefreshGuides();
      openGeneratedGuide(generated.studyGuide);
    } catch (err: any) {
      setError(err?.message || 'Could not generate study guide. Please try again.');
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  const handleDeleteGuide = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingId(id);
    try {
      await studyGuidesApi.remove(id);
      if (activeGuide?.id === id) setActiveGuide(null);
      await onRefreshGuides();
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportMarkdown = (guide: SavedStudyGuide) => {
    const md = buildMarkdownExport(guide);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${guide.title.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_') || 'study_guide'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // =========================================================================
  // VIEW 1: ACTIVE STUDY GUIDE (NOTES + FLASHCARDS + PRACTICE EXAM)
  // =========================================================================
  if (activeGuide) {
    const g: StudyGuideData = activeGuide.guideData;
    const flashcards = g.flashcards || [];
    const quiz = g.selfCheckQuiz || [];
    const currentCard = flashcards[cardIndex];

    const answeredCount = Object.keys(quizAnswers).length;
    const correctCount = quiz.reduce(
      (acc, q, idx) => (quizAnswers[idx] === q.correctAnswer ? acc + 1 : acc),
      0
    );
    const scorePercent = quiz.length > 0 ? Math.round((correctCount / quiz.length) * 100) : 0;

    // Find linked uploaded file for optional download
    const linkedFileId = activeGuide.sourceSchoolworkIds?.[0];
    const linkedFile = linkedFileId ? schoolworks.find((s) => s.id === linkedFileId) : null;

    return (
      <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-200">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setActiveGuide(null)}
            className="px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer hover:opacity-85"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>All Study Guides</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onSaveAsExamReviewer && (
              <button
                type="button"
                disabled={exportedToWorkspace}
                onClick={() => {
                  onSaveAsExamReviewer(activeGuide);
                  setExportedToWorkspace(true);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer hover:opacity-95 disabled:opacity-70"
                style={{ backgroundColor: theme.primary }}
              >
                {exportedToWorkspace ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Saved to Exams</span>
                  </>
                ) : (
                  <>
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Save to Exams</span>
                  </>
                )}
              </button>
            )}

            {linkedFile && (
              <a
                href={schoolworksApi.downloadUrl(linkedFile.id)}
                download={linkedFile.fileName}
                className="px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 hover:opacity-85"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
                title={`Download original file: ${linkedFile.fileName}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Original File</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => handleExportMarkdown(activeGuide)}
              className="p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer hover:opacity-85"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
              title="Export Markdown"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">.md</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer hover:opacity-85"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
              title="Print"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Title & Mode Switcher Card */}
        <div
          className="rounded-3xl p-5 sm:p-7 border space-y-4"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
            >
              {activeGuide.subject}
            </span>
            <span className="text-[11px] flex items-center gap-1" style={{ color: theme.fontMuted }}>
              <Clock className="w-3 h-3" />
              <span>~{g.estimatedStudyMinutes || 20} min read</span>
            </span>
          </div>

          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
              {formatScientificText(g.title)}
            </h1>
            {g.subtitle && (
              <p className="text-xs sm:text-sm mt-1 leading-relaxed" style={{ color: theme.fontMuted }}>
                {formatScientificText(g.subtitle)}
              </p>
            )}
          </div>

          {/* 3 Simple Tabs: Study Notes | Flashcards | Practice Exam */}
          <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2 pt-1">
            {[
              { id: 'notes', label: 'Study Notes', shortLabel: 'Notes', icon: BookOpen, count: g.sections?.length || 0 },
              { id: 'exam', label: 'Practice Exam', shortLabel: 'Practice', icon: HelpCircle, count: quiz.length },
              { id: 'flashcards', label: 'Flashcards', shortLabel: 'Cards', icon: Layers, count: flashcards.length },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = readerTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReaderTab(tab.id as any)}
                  className="px-3 sm:px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
                  style={{
                    backgroundColor: active ? theme.primary : theme.bgPage,
                    borderColor: active ? theme.primary : theme.borderSubtle,
                    color: active ? '#FFFFFF' : theme.fontPrimary,
                  }}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: active ? 'rgba(255,255,255,0.2)' : theme.bgCard,
                    }}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: STUDY NOTES */}
        {readerTab === 'notes' && (
          <div className="space-y-4">
            {g.executiveSummary && (
              <div
                className="rounded-2xl p-4 sm:p-5 border text-xs sm:text-sm leading-relaxed"
                style={{
                  backgroundColor: theme.highlightCardBg,
                  borderColor: theme.primaryBorder,
                  color: theme.fontBody,
                }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block mb-1" style={{ color: theme.primary }}>
                  Quick Summary
                </span>
                {formatScientificText(g.executiveSummary)}
              </div>
            )}

            {g.sections?.map((sec, idx) => (
              <article
                key={idx}
                className="rounded-2xl p-5 sm:p-6 border space-y-3"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                  >
                    {idx + 1}
                  </span>
                  <h2 className="font-serif text-lg sm:text-xl font-bold">
                    {formatScientificText(sec.heading)}
                  </h2>
                </div>

                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: theme.fontBody }}>
                  {formatScientificText(sec.summary)}
                </p>

                {sec.keyPoints?.length > 0 && (
                  <ul className="space-y-2 pt-1">
                    {sec.keyPoints.map((pt, pIdx) => (
                      <li
                        key={pIdx}
                        className="text-xs sm:text-sm flex items-start gap-2.5 leading-relaxed"
                        style={{ color: theme.fontBody }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                          style={{ backgroundColor: theme.primary }}
                        />
                        <span>{formatScientificText(pt)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {sec.highYieldCallout && (
                  <div
                    className="rounded-xl p-3.5 border flex items-start gap-2.5 text-xs leading-relaxed"
                    style={{
                      backgroundColor: theme.primaryLight,
                      borderColor: theme.primaryBorder,
                      color: theme.fontPrimary,
                    }}
                  >
                    <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.primary }} />
                    <div>
                      <span className="font-bold mr-1" style={{ color: theme.primary }}>
                        Remember:
                      </span>
                      <span>{formatScientificText(sec.highYieldCallout)}</span>
                    </div>
                  </div>
                )}
              </article>
            ))}

            {g.keyTerms?.length > 0 && (
              <div
                className="rounded-2xl p-5 sm:p-6 border space-y-3"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <h2 className="font-serif text-lg font-bold">Key Terms</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {g.keyTerms.map((item, i) => (
                    <div
                      key={i}
                      className="rounded-xl p-3.5 border space-y-1"
                      style={{ backgroundColor: theme.bgPage, borderColor: theme.borderSubtle }}
                    >
                      <p className="text-xs font-bold" style={{ color: theme.primary }}>
                        {formatScientificText(item.term)}
                      </p>
                      <p className="text-xs leading-relaxed" style={{ color: theme.fontBody }}>
                        {formatScientificText(item.definition)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {g.formulasAndMechanisms?.length > 0 && (
              <div
                className="rounded-2xl p-5 sm:p-6 border space-y-3"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <h2 className="font-serif text-lg font-bold">Formulas & Pathways</h2>
                <div className="space-y-2.5">
                  {g.formulasAndMechanisms.map((fm, i) => (
                    <div
                      key={i}
                      className="rounded-xl p-4 border space-y-1"
                      style={{ backgroundColor: theme.bgPage, borderColor: theme.borderSubtle }}
                    >
                      <p className="text-xs font-bold">{formatScientificText(fm.name)}</p>
                      <p
                        className="font-mono text-xs px-2.5 py-1.5 rounded-lg inline-block"
                        style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                      >
                        {formatScientificText(fm.expression)}
                      </p>
                      <p className="text-xs leading-relaxed pt-0.5" style={{ color: theme.fontMuted }}>
                        {formatScientificText(fm.significance)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {g.commonPitfalls?.length > 0 && (
              <div
                className="rounded-2xl p-5 border space-y-2.5"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <h2 className="font-serif text-base font-bold flex items-center gap-2 text-amber-600">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Common Exam Traps</span>
                </h2>
                <ul className="space-y-1.5">
                  {g.commonPitfalls.map((pit, i) => (
                    <li key={i} className="text-xs leading-relaxed flex items-start gap-2" style={{ color: theme.fontBody }}>
                      <span className="text-amber-500 font-bold">•</span>
                      <span>{formatScientificText(pit)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Quick CTA to jump straight to Practice Exam */}
            {quiz.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setReaderTab('exam');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full py-3.5 px-5 rounded-2xl text-sm font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                style={{ backgroundColor: theme.primary }}
              >
                <HelpCircle className="w-4 h-4" />
                <span>Take Practice Exam ({quiz.length} questions)</span>
              </button>
            )}
          </div>
        )}

        {/* TAB 2: PRACTICE EXAM */}
        {readerTab === 'exam' && (
          <div className="space-y-4">
            {/* Live Score Banner */}
            {answeredCount > 0 && (
              <div
                className="rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.primaryBorder }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                  >
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold">
                      Score: {correctCount} / {quiz.length} ({scorePercent}%)
                    </p>
                    <p className="text-[11px]" style={{ color: theme.fontMuted }}>
                      {answeredCount === quiz.length
                        ? 'Practice exam complete!'
                        : `${answeredCount} of ${quiz.length} answered`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setQuizAnswers({})}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer hover:opacity-85"
                  style={{ borderColor: theme.borderSubtle, color: theme.fontPrimary }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake Exam</span>
                </button>
              </div>
            )}

            {quiz.map((q, qIdx) => {
              const chosen = quizAnswers[qIdx];
              const isAnswered = chosen !== undefined;
              const isCorrect = chosen === q.correctAnswer;

              return (
                <div
                  key={qIdx}
                  className="rounded-2xl p-5 border space-y-3"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
                >
                  <p className="font-serif text-base font-bold leading-snug">
                    {qIdx + 1}. {formatScientificText(q.question)}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => {
                      const pickedThis = chosen === opt;
                      const rightThis = opt === q.correctAnswer;
                      let borderColor = theme.borderSubtle;
                      let bgColor = theme.bgPage;

                      if (isAnswered) {
                        if (rightThis) {
                          borderColor = '#10B981';
                          bgColor = 'rgba(16, 185, 129, 0.12)';
                        } else if (pickedThis && !rightThis) {
                          borderColor = '#F43F5E';
                          bgColor = 'rgba(244, 63, 94, 0.12)';
                        }
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={isAnswered}
                          onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: opt }))}
                          className="text-left px-4 py-3 rounded-xl border text-xs font-medium transition-all active:scale-[0.99] cursor-pointer disabled:cursor-default min-h-[46px]"
                          style={{
                            backgroundColor: bgColor,
                            borderColor,
                            color: theme.fontPrimary,
                          }}
                        >
                          <span className="font-bold mr-1.5" style={{ color: theme.primary }}>
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          {formatScientificText(opt)}
                        </button>
                      );
                    })}
                  </div>

                  {isAnswered && (
                    <div
                      className={`rounded-xl p-3 text-xs leading-relaxed border ${
                        isCorrect
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-700'
                      }`}
                    >
                      <span className="font-bold mr-1">{isCorrect ? 'Correct!' : 'Not quite.'}</span>
                      {formatScientificText(q.explanation)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: FLASHCARDS */}
        {readerTab === 'flashcards' && (
          <div className="max-w-2xl mx-auto space-y-4">
            {currentCard ? (
              <>
                <div
                  onClick={() => setCardFlipped(!cardFlipped)}
                  className="rounded-3xl p-7 sm:p-12 border min-h-[240px] flex flex-col items-center justify-center text-center cursor-pointer transition-all hover:shadow-sm select-none space-y-4 active:scale-[0.99]"
                  style={{
                    backgroundColor: cardFlipped ? theme.highlightCardBg : theme.bgCard,
                    borderColor: cardFlipped ? theme.primary : theme.borderSubtle,
                  }}
                >
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                  >
                    {cardFlipped ? 'Answer' : `Prompt · ${currentCard.tag || activeGuide.subject}`}
                  </span>
                  <p className="font-serif text-lg sm:text-2xl font-semibold leading-snug max-w-lg">
                    {formatScientificText(cardFlipped ? currentCard.back : currentCard.front)}
                  </p>
                  <span className="text-[11px] flex items-center gap-1.5 pt-2" style={{ color: theme.fontMuted }}>
                    <RotateCw className="w-3 h-3" />
                    <span>Tap card to flip</span>
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    disabled={cardIndex === 0}
                    onClick={() => {
                      setCardIndex((i) => Math.max(0, i - 1));
                      setCardFlipped(false);
                    }}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer disabled:opacity-40 min-h-[44px]"
                    style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>

                  <span className="text-xs font-semibold" style={{ color: theme.fontMuted }}>
                    {cardIndex + 1} / {flashcards.length}
                  </span>

                  <button
                    type="button"
                    disabled={cardIndex >= flashcards.length - 1}
                    onClick={() => {
                      setCardIndex((i) => Math.min(flashcards.length - 1, i + 1));
                      setCardFlipped(false);
                    }}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40 min-h-[44px]"
                    style={{ backgroundColor: theme.primary }}
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <p className="text-center text-xs py-8" style={{ color: theme.fontMuted }}>
                No flashcards in this study guide.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: EFFORTLESS 1-STEP UPLOAD -> INSTANT NOTES & PRACTICE EXAM
  // =========================================================================
  return (
    <div className="space-y-7 animate-in fade-in duration-200">
      {/* Minimal Header */}
      <div className="space-y-1">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
          AI Study Guide
        </h1>
        <p className="text-xs sm:text-sm" style={{ color: theme.fontMuted }}>
          Upload any schoolwork — Bloomie automatically turns it into clean study notes, flashcards, and a practice exam.
        </p>
      </div>

      {/* Main 1-Step Upload / Paste Card */}
      <section
        className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-4"
        style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
      >
        {/* Simple Mode Toggle + Optional Settings Button */}
        <div className="flex items-center justify-between gap-2">
          <div
            className="inline-flex p-1 rounded-xl border"
            style={{ backgroundColor: theme.bgPage, borderColor: theme.borderSubtle }}
          >
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                setInputMode('upload');
                setError('');
              }}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
              style={{
                backgroundColor: inputMode === 'upload' ? theme.bgCard : 'transparent',
                color: inputMode === 'upload' ? theme.primary : theme.fontMuted,
              }}
            >
              Upload File
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                setInputMode('paste');
                setError('');
              }}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
              style={{
                backgroundColor: inputMode === 'paste' ? theme.bgCard : 'transparent',
                color: inputMode === 'paste' ? theme.primary : theme.fontMuted,
              }}
            >
              Paste Notes
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowOptions(!showOptions)}
            className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1 cursor-pointer hover:opacity-85"
            style={{ borderColor: theme.borderSubtle, color: theme.fontMuted }}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Options</span>
            {showOptions ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Optional Collapsed Settings (Hidden by Default for Zero Friction) */}
        {showOptions && (
          <div
            className="rounded-2xl p-4 border space-y-3 animate-in fade-in duration-150"
            style={{ backgroundColor: theme.bgPage, borderColor: theme.borderSubtle }}
          >
            <div className="space-y-1">
              <label htmlFor="sg-opt-subject" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                Subject (optional — auto-detected from your file)
              </label>
              <input
                id="sg-opt-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Microbiology, Botany, Pharmacology"
                className="w-full rounded-xl px-3.5 py-2 text-xs border outline-none"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                  Detail Level
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'quick', label: 'Quick' },
                    { id: 'comprehensive', label: 'Balanced' },
                    { id: 'deep', label: 'Deep' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDepth(opt.id as any)}
                      className="py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer"
                      style={{
                        backgroundColor: depth === opt.id ? theme.primaryLight : theme.bgCard,
                        borderColor: depth === opt.id ? theme.primary : theme.borderSubtle,
                        color: depth === opt.id ? theme.primary : theme.fontBody,
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                  Style
                </span>
                <select
                  value={focusStyle}
                  onChange={(e) => setFocusStyle(e.target.value as any)}
                  className="w-full rounded-xl px-3 py-1.5 text-xs border outline-none"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
                >
                  <option value="exam_prep">Exam Prep</option>
                  <option value="concept_map">Concept Map</option>
                  <option value="clinical_applied">Applied / Case</option>
                  <option value="active_recall">Active Recall</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border bg-rose-500/10 border-rose-500/30 text-rose-600"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isProcessing ? (
          /* Clean Single Loading State */
          <div
            className="rounded-2xl border p-10 text-center flex flex-col items-center justify-center gap-3"
            style={{ backgroundColor: theme.bgPage, borderColor: theme.primaryBorder }}
          >
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: theme.primary }}
            >
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <p className="font-serif text-base font-bold">Creating your study guide...</p>
              <p className="text-xs" style={{ color: theme.fontMuted }}>
                {statusText || 'Reading your schoolwork and building notes & practice exam...'}
              </p>
            </div>
          </div>
        ) : inputMode === 'upload' ? (
          /* 1-TAP DROPZONE: Select a file -> immediately uploads & generates */
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleInstantFileUpload(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-all hover:opacity-95 active:scale-[0.99]"
            style={{
              borderColor: isDragging ? theme.primary : theme.primaryBorder,
              backgroundColor: isDragging ? theme.primaryLight : theme.bgPage,
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.txt,.md,.csv,.json,.doc,.docx,.png,.jpg,.jpeg,.webp"
              onChange={(e) => handleInstantFileUpload(e.target.files?.[0])}
            />
            <div className="flex flex-col items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-xs"
                style={{ backgroundColor: theme.primary }}
              >
                <Upload className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="font-serif text-base sm:text-lg font-bold">
                  Tap or drop your schoolwork here
                </p>
                <p className="text-xs max-w-sm mx-auto" style={{ color: theme.fontMuted }}>
                  PDF, photo of notes, TXT, Markdown, or DOCX (up to 8 MB). Notes &amp; a practice exam will generate automatically.
                </p>
              </div>
              <span
                className="mt-1 px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                style={{ backgroundColor: theme.primary }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Choose File &amp; Generate</span>
              </span>
            </div>
          </div>
        ) : (
          /* SIMPLE PASTE / TOPIC FORM */
          <form onSubmit={handlePasteGenerate} className="space-y-3">
            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your lecture notes or type any topic (e.g. 'Gram staining & bacterial cell walls')..."
              className="w-full rounded-2xl p-4 text-sm leading-relaxed border outline-none resize-y"
              style={{
                backgroundColor: theme.bgPage,
                borderColor: theme.borderSubtle,
                color: theme.fontPrimary,
              }}
            />
            <button
              type="submit"
              className="w-full py-3.5 px-5 rounded-xl text-sm font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
              style={{ backgroundColor: theme.primary }}
            >
              <Sparkles className="w-4 h-4" />
              <span>Generate Notes &amp; Practice Exam</span>
            </button>
          </form>
        )}
      </section>

      {/* Saved Study Guides Library */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold">Your Study Guides ({studyGuides.length})</h2>
        </div>

        {isLoadingGuides ? (
          <div
            className="rounded-2xl p-8 border text-center flex items-center justify-center gap-2 text-xs"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontMuted }}
          >
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading your study guides...</span>
          </div>
        ) : studyGuides.length === 0 ? (
          <div
            className="rounded-2xl p-8 border text-center space-y-2"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
          >
            <FileText className="w-7 h-7 mx-auto opacity-35" style={{ color: theme.primary }} />
            <p className="text-xs" style={{ color: theme.fontMuted }}>
              Upload your first schoolwork above — your notes and practice exams will appear right here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {studyGuides.map((guide) => (
              <div
                key={guide.id}
                onClick={() => openGeneratedGuide(guide)}
                className="rounded-2xl p-5 border hover:shadow-xs active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-3 group"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                    >
                      {guide.subject}
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === guide.id}
                      onClick={(e) => handleDeleteGuide(guide.id, e)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500 cursor-pointer"
                      aria-label="Delete study guide"
                    >
                      {deletingId === guide.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <h3 className="font-serif text-base sm:text-lg font-bold group-hover:underline leading-snug">
                    {formatScientificText(guide.title)}
                  </h3>

                  <p className="text-xs line-clamp-2 leading-relaxed" style={{ color: theme.fontMuted }}>
                    {formatScientificText(guide.guideData?.executiveSummary || guide.guideData?.subtitle || '')}
                  </p>
                </div>

                <div
                  className="pt-2.5 border-t flex items-center justify-between text-[11px]"
                  style={{ borderColor: theme.borderSubtle, color: theme.fontMuted }}
                >
                  <span>
                    {guide.guideData?.sections?.length || 0} notes · {guide.guideData?.selfCheckQuiz?.length || 0} practice Qs
                  </span>
                  <span className="font-semibold" style={{ color: theme.primary }}>
                    Study →
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
