import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Brain,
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
  CheckSquare,
  Square,
  FileText,
  AlertCircle,
  Lightbulb,
} from 'lucide-react';
import { useFlowerTheme } from '../context/ThemeContext';
import {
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
  preselectedSchoolworkIds?: string[];
  preselectedSubject?: string;
  onClearPreselection?: () => void;
  onRefreshGuides: () => Promise<void>;
  onSaveAsExamReviewer?: (guide: SavedStudyGuide) => void;
}

function buildMarkdownExport(guide: SavedStudyGuide): string {
  const g = guide.guideData;
  const lines: string[] = [
    `# ${g.title}`,
    `> ${g.subtitle}`,
    '',
    `**Subject:** ${guide.subject} | **Depth:** ${guide.depth} | **Est. Study Time:** ${g.estimatedStudyMinutes} min`,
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
    lines.push('## Core Study Sections');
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

  if (g.commonPitfalls?.length) {
    lines.push('## Common Pitfalls & Exam Traps');
    g.commonPitfalls.forEach((p) => lines.push(`- ${p}`));
    lines.push('');
  }

  if (g.flashcards?.length) {
    lines.push('## Active Recall Flashcards');
    g.flashcards.forEach((fc, i) => {
      lines.push(`${i + 1}. **Q:** ${fc.front}`);
      lines.push(`   **A:** ${fc.back}`);
    });
    lines.push('');
  }

  if (g.studyPlan?.length) {
    lines.push('## Recommended Study Plan');
    g.studyPlan.forEach((sp) => lines.push(`- **${sp.step}** (${sp.duration}): ${sp.focus}`));
  }

  return lines.join('\n');
}

export const StudyGuideGeneratorView: React.FC<StudyGuideGeneratorViewProps> = ({
  schoolworks,
  studyGuides,
  isLoadingGuides,
  preselectedSchoolworkIds = [],
  preselectedSubject = '',
  onClearPreselection,
  onRefreshGuides,
  onSaveAsExamReviewer,
}) => {
  const { theme } = useFlowerTheme();

  // Generator Form State
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(preselectedSubject || '');
  const [topicOrText, setTopicOrText] = useState('');
  const [selectedSchoolworkIds, setSelectedSchoolworkIds] = useState<string[]>(preselectedSchoolworkIds);
  const [depth, setDepth] = useState<'quick' | 'comprehensive' | 'deep'>('comprehensive');
  const [focusStyle, setFocusStyle] = useState<'exam_prep' | 'concept_map' | 'clinical_applied' | 'active_recall'>('exam_prep');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  // Active Guide Reader State
  const [activeGuide, setActiveGuide] = useState<SavedStudyGuide | null>(null);
  const [readerTab, setReaderTab] = useState<'guide' | 'flashcards' | 'quiz'>('guide');
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [exportedToWorkspace, setExportedToWorkspace] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedSchoolworkIds.length > 0) {
      setSelectedSchoolworkIds(preselectedSchoolworkIds);
      if (preselectedSubject) setSubject(preselectedSubject);
      setActiveGuide(null);
      onClearPreselection?.();
    }
  }, [preselectedSchoolworkIds, preselectedSubject, onClearPreselection]);

  const toggleSchoolwork = (id: string) => {
    setSelectedSchoolworkIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (selectedSchoolworkIds.length === 0 && !topicOrText.trim()) {
      setError('Please select at least one uploaded schoolwork or enter a topic/notes below.');
      return;
    }

    setIsGenerating(true);
    try {
      const res = await studyGuidesApi.generate({
        title: title.trim() || undefined,
        subject: subject.trim() || 'General',
        topicOrText: topicOrText.trim(),
        schoolworkIds: selectedSchoolworkIds,
        depth,
        focusStyle,
      });

      setActiveGuide(res.studyGuide);
      setReaderTab('guide');
      setCardIndex(0);
      setCardFlipped(false);
      setQuizAnswers({});
      setExportedToWorkspace(false);
      await onRefreshGuides();
    } catch (err: any) {
      setError(err?.message || 'Failed to generate study guide. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenGuide = (guide: SavedStudyGuide) => {
    setActiveGuide(guide);
    setReaderTab('guide');
    setCardIndex(0);
    setCardFlipped(false);
    setQuizAnswers({});
    setExportedToWorkspace(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  // RENDER: ACTIVE STUDY GUIDE READER
  if (activeGuide) {
    const g: StudyGuideData = activeGuide.guideData;
    const flashcards = g.flashcards || [];
    const quiz = g.selfCheckQuiz || [];
    const currentCard = flashcards[cardIndex];

    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveGuide(null)}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer hover:opacity-85"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back to Generator & Library</span>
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
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer hover:opacity-95 disabled:opacity-70"
                style={{ backgroundColor: theme.primary }}
              >
                {exportedToWorkspace ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Added to Exams!</span>
                  </>
                ) : (
                  <>
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Save as Exam Reviewer</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleExportMarkdown(activeGuide)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer hover:opacity-85"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer hover:opacity-85"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle, color: theme.fontPrimary }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Hero Banner */}
        <div
          className="rounded-3xl p-6 sm:p-8 border space-y-4"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
            >
              {activeGuide.subject}
            </span>
            <span
              className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border capitalize"
              style={{ borderColor: theme.borderSubtle, color: theme.fontMuted }}
            >
              {activeGuide.depth} · {activeGuide.focusStyle.replace('_', ' ')}
            </span>
            <span className="text-[11px] flex items-center gap-1" style={{ color: theme.fontMuted }}>
              <Clock className="w-3 h-3" />
              <span>~{g.estimatedStudyMinutes || 25} min study</span>
            </span>
          </div>

          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
              {formatScientificText(g.title)}
            </h1>
            {g.subtitle && (
              <p className="text-xs sm:text-sm mt-1.5 leading-relaxed" style={{ color: theme.fontMuted }}>
                {formatScientificText(g.subtitle)}
              </p>
            )}
          </div>

          {g.executiveSummary && (
            <div
              className="rounded-2xl p-4 border text-xs sm:text-sm leading-relaxed"
              style={{
                backgroundColor: theme.highlightCardBg,
                borderColor: theme.primaryBorder,
                color: theme.fontBody,
              }}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider block mb-1" style={{ color: theme.primary }}>
                Executive Summary
              </span>
              {formatScientificText(g.executiveSummary)}
            </div>
          )}

          {/* Reader Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {[
              { id: 'guide', label: 'Study Guide', icon: BookOpen, count: g.sections?.length || 0 },
              { id: 'flashcards', label: 'Flashcards', icon: Layers, count: flashcards.length },
              { id: 'quiz', label: 'Self-Check Quiz', icon: HelpCircle, count: quiz.length },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = readerTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReaderTab(tab.id as any)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.primary : theme.bgPage,
                    borderColor: active ? theme.primary : theme.borderSubtle,
                    color: active ? '#FFFFFF' : theme.fontPrimary,
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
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

        {/* TAB 1: FULL STUDY GUIDE */}
        {readerTab === 'guide' && (
          <div className="space-y-5">
            {/* Learning Objectives */}
            {g.learningObjectives?.length > 0 && (
              <div
                className="rounded-2xl p-5 border space-y-3"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" style={{ color: theme.primary }} />
                  <span>Learning Objectives</span>
                </h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {g.learningObjectives.map((obj, i) => (
                    <li
                      key={i}
                      className="text-xs sm:text-sm flex items-start gap-2 leading-relaxed"
                      style={{ color: theme.fontBody }}
                    >
                      <span className="font-bold mt-0.5" style={{ color: theme.primary }}>
                        {i + 1}.
                      </span>
                      <span>{formatScientificText(obj)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Core Sections */}
            {g.sections?.map((sec, idx) => (
              <article
                key={idx}
                className="rounded-2xl p-5 sm:p-6 border space-y-3.5"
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
                        High-Yield Pearl:
                      </span>
                      <span>{formatScientificText(sec.highYieldCallout)}</span>
                    </div>
                  </div>
                )}
              </article>
            ))}

            {/* Key Terms */}
            {g.keyTerms?.length > 0 && (
              <div
                className="rounded-2xl p-5 sm:p-6 border space-y-3.5"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <h2 className="font-serif text-lg font-bold">Key Terms & Glossary</h2>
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

            {/* Formulas & Mechanisms */}
            {g.formulasAndMechanisms?.length > 0 && (
              <div
                className="rounded-2xl p-5 sm:p-6 border space-y-3.5"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <h2 className="font-serif text-lg font-bold">Core Formulas, Pathways & Frameworks</h2>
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

            {/* Pitfalls + Study Plan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {g.commonPitfalls?.length > 0 && (
                <div
                  className="rounded-2xl p-5 border space-y-3"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
                >
                  <h2 className="font-serif text-base font-bold flex items-center gap-2 text-amber-600">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Common Pitfalls & Exam Traps</span>
                  </h2>
                  <ul className="space-y-2">
                    {g.commonPitfalls.map((pit, i) => (
                      <li key={i} className="text-xs leading-relaxed flex items-start gap-2" style={{ color: theme.fontBody }}>
                        <span className="text-amber-500 font-bold">•</span>
                        <span>{formatScientificText(pit)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {g.studyPlan?.length > 0 && (
                <div
                  className="rounded-2xl p-5 border space-y-3"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
                >
                  <h2 className="font-serif text-base font-bold flex items-center gap-2">
                    <Clock className="w-4 h-4" style={{ color: theme.primary }} />
                    <span>Recommended Study Plan</span>
                  </h2>
                  <div className="space-y-2.5">
                    {g.studyPlan.map((step, i) => (
                      <div key={i} className="flex items-start gap-2.5 text-xs">
                        <span
                          className="px-2 py-0.5 rounded-md font-mono font-bold text-[10px] shrink-0"
                          style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                        >
                          {step.duration}
                        </span>
                        <div>
                          <p className="font-bold">{step.step}</p>
                          <p style={{ color: theme.fontMuted }}>{step.focus}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: INTERACTIVE FLASHCARDS */}
        {readerTab === 'flashcards' && (
          <div className="max-w-2xl mx-auto space-y-4">
            {currentCard ? (
              <>
                <div
                  onClick={() => setCardFlipped(!cardFlipped)}
                  className="rounded-3xl p-8 sm:p-12 border min-h-[260px] flex flex-col items-center justify-center text-center cursor-pointer transition-all hover:shadow-sm select-none space-y-4"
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
                    <span>Click card to flip</span>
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
                    className="px-4 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>

                  <span className="text-xs font-semibold" style={{ color: theme.fontMuted }}>
                    Card {cardIndex + 1} of {flashcards.length}
                  </span>

                  <button
                    type="button"
                    disabled={cardIndex >= flashcards.length - 1}
                    onClick={() => {
                      setCardIndex((i) => Math.min(flashcards.length - 1, i + 1));
                      setCardFlipped(false);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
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

        {/* TAB 3: SELF-CHECK QUIZ */}
        {readerTab === 'quiz' && (
          <div className="space-y-4">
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
                          className="text-left px-4 py-3 sm:py-2.5 rounded-xl border text-xs sm:text-xs font-medium transition-all active:scale-[0.99] cursor-pointer disabled:cursor-default min-h-[46px]"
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
      </div>
    );
  }

  // RENDER: GENERATOR + SAVED STUDY GUIDES LIBRARY
  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
          AI Study Guide Generator
        </h1>
        <p className="text-xs sm:text-sm mt-1" style={{ color: theme.fontMuted }}>
          Combine your uploaded schoolworks or paste any topic — Bloomie AI synthesizes structured notes, flashcards, exam traps, and a self-check quiz.
        </p>
      </div>

      {/* Generator Form Card */}
      <form
        onSubmit={handleGenerate}
        className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-5"
        style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
            style={{ backgroundColor: theme.primary }}
          >
            <Brain className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-serif text-base font-bold">Configure Study Guide</h2>
            <p className="text-[11px]" style={{ color: theme.fontMuted }}>
              Powered by Gemini · Automatically saved to your Neon database
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border bg-rose-500/10 border-rose-500/30 text-rose-600"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="sg-subject" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
              Subject / Course *
            </label>
            <input
              id="sg-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Microbiology, Cell Biology, World History"
              className="w-full rounded-xl px-3.5 py-2 text-xs border outline-none"
              style={{
                backgroundColor: theme.bgPage,
                borderColor: theme.borderSubtle,
                color: theme.fontPrimary,
              }}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="sg-title" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
              Custom Title (optional)
            </label>
            <input
              id="sg-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Auto-generated if left blank"
              className="w-full rounded-xl px-3.5 py-2 text-xs border outline-none"
              style={{
                backgroundColor: theme.bgPage,
                borderColor: theme.borderSubtle,
                color: theme.fontPrimary,
              }}
            />
          </div>
        </div>

        {/* Select Uploaded Schoolworks */}
        {schoolworks.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                Attach Uploaded Schoolworks ({selectedSchoolworkIds.length} selected)
              </span>
              {selectedSchoolworkIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSchoolworkIds([])}
                  className="text-[11px] font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.primary }}
                >
                  Clear selection
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
              {schoolworks.map((sw) => {
                const checked = selectedSchoolworkIds.includes(sw.id);
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => toggleSchoolwork(sw.id)}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer"
                    style={{
                      backgroundColor: checked ? theme.primaryLight : theme.bgPage,
                      borderColor: checked ? theme.primary : theme.borderSubtle,
                    }}
                  >
                    <span className="shrink-0" style={{ color: checked ? theme.primary : theme.fontMuted }}>
                      {checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{sw.title}</p>
                      <p className="text-[10px] truncate" style={{ color: theme.fontMuted }}>
                        {sw.subject} · {sw.fileName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Topic or Notes Input */}
        <div className="space-y-1">
          <label htmlFor="sg-notes" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
            Additional Topic, Syllabus, or Lecture Notes
          </label>
          <textarea
            id="sg-notes"
            rows={4}
            value={topicOrText}
            onChange={(e) => setTopicOrText(e.target.value)}
            placeholder="Describe what you're studying (e.g. 'Gram-positive vs Gram-negative cell walls, acid-fast staining, and vaccine types') or paste your raw notes here..."
            className="w-full rounded-2xl p-3.5 text-xs leading-relaxed border outline-none resize-y"
            style={{
              backgroundColor: theme.bgPage,
              borderColor: theme.borderSubtle,
              color: theme.fontPrimary,
            }}
          />
        </div>

        {/* Depth & Style */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
              Study Depth
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'quick', label: 'Quick Cram' },
                { id: 'comprehensive', label: 'Balanced' },
                { id: 'deep', label: 'Deep Mastery' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDepth(opt.id as any)}
                  className="py-2 px-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer"
                  style={{
                    backgroundColor: depth === opt.id ? theme.primaryLight : theme.bgPage,
                    borderColor: depth === opt.id ? theme.primary : theme.borderSubtle,
                    color: depth === opt.id ? theme.primary : theme.fontBody,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
              Focus Style
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'exam_prep', label: 'Exam Prep' },
                { id: 'concept_map', label: 'Concept Map' },
                { id: 'clinical_applied', label: 'Applied / Case' },
                { id: 'active_recall', label: 'Active Recall' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFocusStyle(opt.id as any)}
                  className="py-2 px-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer"
                  style={{
                    backgroundColor: focusStyle === opt.id ? theme.primaryLight : theme.bgPage,
                    borderColor: focusStyle === opt.id ? theme.primary : theme.borderSubtle,
                    color: focusStyle === opt.id ? theme.primary : theme.fontBody,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={isGenerating}
            className="w-full sm:w-auto px-6 py-3.5 sm:py-3 rounded-xl text-sm font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 min-h-[48px]"
            style={{ backgroundColor: theme.primary }}
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Synthesizing Study Guide with Gemini AI...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate AI Study Guide</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Saved Study Guides Library */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold">Saved Study Guides ({studyGuides.length})</h2>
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
              Your generated AI study guides will appear here and stay synced across logins.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {studyGuides.map((guide) => (
              <div
                key={guide.id}
                onClick={() => handleOpenGuide(guide)}
                className="rounded-2xl p-5 border hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3 group"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                      >
                        {guide.subject}
                      </span>
                      <span
                        className="text-[10px] px-2 py-0.5 rounded-full border capitalize"
                        style={{ borderColor: theme.borderSubtle, color: theme.fontMuted }}
                      >
                        {guide.depth}
                      </span>
                    </div>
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
                    {guide.guideData?.sections?.length || 0} sections · {guide.guideData?.flashcards?.length || 0} cards · {guide.guideData?.selfCheckQuiz?.length || 0} quiz
                  </span>
                  <span className="font-semibold" style={{ color: theme.primary }}>
                    Open →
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
