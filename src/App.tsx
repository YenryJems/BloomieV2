import React, { useState, useEffect, useCallback, useRef } from 'react';
import { initialExams } from './data/defaultExams';
import {
  Exam,
  Subject,
  Reviewer,
  NoteItem,
  QuizQuestion,
  PageView,
  WorkspaceTab,
  QuizAccuracyResult,
  FlowerThemeId,
} from './types';
import { ThemeProvider, useFlowerTheme } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemePicker } from './components/ThemePicker';
import { UserMenu } from './components/UserMenu';
import { LoginPage } from './components/LoginPage';
import { HomePage, HomeSection } from './components/HomePage';
import { ExamSidebar } from './components/ExamSidebar';
import { ExamOverviewView } from './components/ExamOverviewView';
import { NotesView } from './components/NotesView';
import { QuizView } from './components/QuizView';
import { AddSourceModal } from './components/AddSourceModal';
import {
  schoolworksApi,
  studyGuidesApi,
  workspaceApi,
  SchoolworkItem,
  SavedStudyGuide,
} from './services/api';
import {
  Menu,
  PanelLeft,
  PanelLeftClose,
  Home,
  Sparkles,
  Plus,
  Loader2,
  LayoutGrid,
} from 'lucide-react';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

function AppContent() {
  const { theme, themeId, setThemeId } = useFlowerTheme();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [exams, setExams] = useState<Exam[]>(() => {
    try {
      const saved = localStorage.getItem('bloomie_microbio_v14') || localStorage.getItem('bloomie_microbio_v13') || localStorage.getItem('bloomie_microbio_v12');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge initialExams with saved progress and preserve any custom/user-created exams
          const initialIds = new Set(initialExams.map((e) => e.id));
          const customExams = parsed.filter((p: Exam) => !initialIds.has(p.id));
          const mergedBuiltins = initialExams.map((initialExam) => {
            const savedExam = parsed.find((p: Exam) => p.id === initialExam.id);
            if (!savedExam) return initialExam;
            const updatedSubjects = initialExam.subjects.map((initialSubj) => {
              const savedSubj = savedExam.subjects.find((s: Subject) => s.id === initialSubj.id);
              if (!savedSubj) return initialSubj;
              const savedRevMap = new Map<string, Reviewer>(savedSubj.reviewers.map((r: Reviewer) => [r.id, r]));
              const mergedReviewers = initialSubj.reviewers.map((initialRev) => {
                const existing = savedRevMap.get(initialRev.id);
                if (existing) {
                  return {
                    ...initialRev,
                    notesScrollProgress: existing.notesScrollProgress ?? initialRev.notesScrollProgress,
                    quizAccuracy: existing.quizAccuracy ?? initialRev.quizAccuracy,
                  };
                }
                return initialRev;
              });
              const initialRevIds = new Set(initialSubj.reviewers.map((r) => r.id));
              const customRevs = savedSubj.reviewers.filter((r: Reviewer) => !initialRevIds.has(r.id));
              return { ...savedSubj, reviewers: [...customRevs, ...mergedReviewers] };
            });
            return { ...savedExam, subjects: updatedSubjects };
          });
          return [...customExams, ...mergedBuiltins];
        }
      }
    } catch (e) {
      console.warn('Failed to parse saved exams', e);
    }
    return initialExams;
  });

  const [pageView, setPageView] = useState<PageView>('home');
  const [homeSection, setHomeSection] = useState<HomeSection>('exams');
  const [selectedExamId, setSelectedExamId] = useState<string>(() => initialExams[0]?.id || '');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedReviewerId, setSelectedReviewerId] = useState<string>('');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('notes');

  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isSidebarRetracted, setIsSidebarRetracted] = useState(false);
  const [scrollPercent, setScrollPercent] = useState(0);

  // AddSourceModal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalSubjectId, setAddModalSubjectId] = useState<string | undefined>(undefined);
  const [addModalMode, setAddModalMode] = useState<'source' | 'subject' | 'quiz'>('source');

  // Neon-backed Schoolworks & AI Study Guides
  const [schoolworks, setSchoolworks] = useState<SchoolworkItem[]>([]);
  const [isLoadingSchoolworks, setIsLoadingSchoolworks] = useState(false);
  const [studyGuides, setStudyGuides] = useState<SavedStudyGuide[]>([]);
  const [isLoadingGuides, setIsLoadingGuides] = useState(false);
  const workspaceLoadedRef = useRef(false);

  const refreshSchoolworks = useCallback(async () => {
    if (!user) return;
    setIsLoadingSchoolworks(true);
    try {
      const res = await schoolworksApi.list();
      setSchoolworks(res.schoolworks || []);
    } catch (err) {
      console.warn('Failed to load schoolworks:', err);
    } finally {
      setIsLoadingSchoolworks(false);
    }
  }, [user]);

  const refreshGuides = useCallback(async () => {
    if (!user) return;
    setIsLoadingGuides(true);
    try {
      const res = await studyGuidesApi.list();
      setStudyGuides(res.studyGuides || []);
    } catch (err) {
      console.warn('Failed to load study guides:', err);
    } finally {
      setIsLoadingGuides(false);
    }
  }, [user]);

  // Load user's workspace, schoolworks, and study guides from Neon on login
  useEffect(() => {
    if (!user) {
      workspaceLoadedRef.current = false;
      setSchoolworks([]);
      setStudyGuides([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const ws = await workspaceApi.load();
        if (!cancelled) {
          if (ws.hasWorkspace && Array.isArray(ws.exams) && ws.exams.length > 0) {
            setExams(ws.exams);
          }
          if (ws.themeId) {
            setThemeId(ws.themeId as FlowerThemeId);
          }
          workspaceLoadedRef.current = true;
        }
      } catch (err) {
        console.warn('Failed to load Neon workspace:', err);
        workspaceLoadedRef.current = true;
      }
    })();

    refreshSchoolworks();
    refreshGuides();

    return () => {
      cancelled = true;
    };
  }, [user, refreshSchoolworks, refreshGuides]);

  // Sync exams to localStorage + debounced sync to Neon Postgres
  useEffect(() => {
    try {
      localStorage.setItem('bloomie_microbio_v14', JSON.stringify(exams));
    } catch (e) {
      console.warn('Failed to save exams locally', e);
    }

    if (!user || !workspaceLoadedRef.current) return;
    const timer = setTimeout(() => {
      workspaceApi.save({ exams, themeId }).catch((err) => {
        console.warn('Failed to sync workspace to Neon:', err);
      });
    }, 800);

    return () => clearTimeout(timer);
  }, [exams, themeId, user]);

  // Window scroll tracker for minimalistic progress bar in sticky header
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollHeight > 10) {
        const pct = Math.min(100, Math.max(0, Math.round((scrollTop / scrollHeight) * 100)));
        setScrollPercent(pct);
      } else {
        setScrollPercent(0);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [pageView, workspaceTab, selectedReviewerId]);

  const currentExam = exams.find((e) => e.id === selectedExamId) || exams[0];
  const currentSubject =
    currentExam?.subjects.find((s) => s.id === selectedSubjectId) || currentExam?.subjects[0];
  const currentReviewer =
    currentSubject?.reviewers.find((r) => r.id === selectedReviewerId) || currentSubject?.reviewers[0];

  useEffect(() => {
    if (currentExam && currentExam.subjects.length > 0) {
      if (!selectedSubjectId || !currentExam.subjects.some((s) => s.id === selectedSubjectId)) {
        const firstSubject = currentExam.subjects[0];
        setSelectedSubjectId(firstSubject.id);
        if (firstSubject.reviewers.length > 0) {
          setSelectedReviewerId(firstSubject.reviewers[0].id);
        }
      }
    }
  }, [selectedExamId, currentExam]);

  const handleSelectExam = (examId: string) => {
    setSelectedExamId(examId);
    const targetExam = exams.find((e) => e.id === examId) || exams[0];
    if (targetExam && targetExam.subjects.length > 0) {
      setSelectedSubjectId(targetExam.subjects[0].id);
      if (targetExam.subjects[0].reviewers.length > 0) {
        setSelectedReviewerId(targetExam.subjects[0].reviewers[0].id);
        setWorkspaceTab('notes');
      } else {
        setWorkspaceTab('overview');
      }
    } else {
      setWorkspaceTab('overview');
    }
    setPageView('exam_workspace');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleCreateExam = (title: string, code: string, description: string) => {
    const newSubjectId = `subj-${Date.now()}`;
    const newExam: Exam = {
      id: `exam-${Date.now()}`,
      title,
      code: code || undefined,
      description: description || 'Custom study workspace',
      subjects: [
        {
          id: newSubjectId,
          name: title,
          description: description || 'Core subject notes and practice quizzes',
          color: theme.primary,
          reviewers: [],
        },
      ],
    };
    setExams((prev) => [newExam, ...prev]);
    setSelectedExamId(newExam.id);
    setSelectedSubjectId(newSubjectId);
    setSelectedReviewerId('');
    setWorkspaceTab('overview');
    setPageView('exam_workspace');
  };

  const handleSaveGuideAsReviewer = (guide: SavedStudyGuide) => {
    const g = guide.guideData;
    const notes: NoteItem[] = [
      ...(g.executiveSummary
        ? [
            {
              id: `sg-sum-${Date.now()}`,
              title: 'Executive Summary',
              category: 'Summary' as const,
              content: g.executiveSummary,
              importance: 'high' as const,
              tags: [guide.subject, 'AI Study Guide'],
              highlighted: true,
            },
          ]
        : []),
      ...(g.sections || []).map((sec, idx) => ({
        id: `sg-sec-${Date.now()}-${idx}`,
        title: sec.heading,
        category: 'Concept' as const,
        content: [
          sec.summary,
          ...(sec.keyPoints || []).map((p) => `• ${p}`),
          sec.highYieldCallout ? `High-Yield Pearl: ${sec.highYieldCallout}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        importance: 'high' as const,
        tags: [guide.subject],
        highlighted: Boolean(sec.highYieldCallout),
      })),
      ...(g.keyTerms?.length
        ? [
            {
              id: `sg-terms-${Date.now()}`,
              title: 'Key Terms & Definitions',
              category: 'Definition' as const,
              content: g.keyTerms.map((t) => `${t.term}: ${t.definition}`).join('\n'),
              importance: 'medium' as const,
              tags: ['Glossary'],
              highlighted: false,
            },
          ]
        : []),
    ];

    const questions: QuizQuestion[] = (g.selfCheckQuiz || []).map((q, idx) => ({
      id: `sg-q-${Date.now()}-${idx}`,
      type: 'multiple_choice' as const,
      question: q.question,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      points: 4,
    }));

    const newReviewer: Reviewer = {
      id: `rev-sg-${Date.now()}`,
      name: `${guide.title} — Notes & Quiz`,
      fileName: 'AI Study Guide',
      fileSnippet: g.subtitle || g.executiveSummary?.slice(0, 140),
      questionTypes: ['multiple_choice'],
      questionCount: questions.length,
      notes,
      questions,
      createdAt: new Date().toISOString().split('T')[0],
    };

    const aiExamId = 'exam-ai-study-guides';
    setExams((prev) => {
      const exists = prev.some((ex) => ex.id === aiExamId);
      if (exists) {
        return prev.map((ex) => {
          if (ex.id !== aiExamId) return ex;
          const subj = ex.subjects[0];
          return {
            ...ex,
            subjects: [
              {
                ...subj,
                reviewers: [newReviewer, ...subj.reviewers],
              },
              ...ex.subjects.slice(1),
            ],
          };
        });
      }
      const createdExam: Exam = {
        id: aiExamId,
        title: 'AI Study Guides & Reviewers',
        code: 'AI-GEN',
        description: 'Personalized study guides and practice quizzes generated with Bloomie AI from your schoolworks.',
        subjects: [
          {
            id: 'subj-ai-guides',
            name: 'Generated Study Guides',
            description: 'Converted from AI Study Guide Generator',
            color: theme.primary,
            reviewers: [newReviewer],
          },
        ],
      };
      return [createdExam, ...prev];
    });
  };

  const handleSelectExamAndReviewer = (
    examId: string,
    subjectId?: string,
    reviewerId?: string,
    preferredTab: WorkspaceTab = 'notes'
  ) => {
    setSelectedExamId(examId);
    const targetExam = exams.find((e) => e.id === examId) || exams[0];
    const targetSubject = subjectId
      ? targetExam?.subjects.find((s) => s.id === subjectId)
      : targetExam?.subjects[0];

    if (targetSubject) {
      setSelectedSubjectId(targetSubject.id);
      if (reviewerId) {
        setSelectedReviewerId(reviewerId);
      } else if (targetSubject.reviewers.length > 0) {
        setSelectedReviewerId(targetSubject.reviewers[0].id);
      }
    }
    setWorkspaceTab(preferredTab);
    setPageView('exam_workspace');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSelectReviewer = (subjectId: string, reviewerId: string, preferredTab?: WorkspaceTab) => {
    setSelectedSubjectId(subjectId);
    setSelectedReviewerId(reviewerId);
    if (preferredTab) {
      setWorkspaceTab(preferredTab);
    } else {
      const subj = currentExam?.subjects.find((s) => s.id === subjectId);
      const rev = subj?.reviewers.find((r) => r.id === reviewerId);
      if (rev && rev.notes.length === 0 && rev.questions.length > 0) {
        setWorkspaceTab('quiz');
      } else {
        setWorkspaceTab('notes');
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSelectReviewerAndTab = (subjectId: string, reviewerId: string, tab: WorkspaceTab) => {
    setSelectedSubjectId(subjectId);
    setSelectedReviewerId(reviewerId);
    setWorkspaceTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSwitchTab = (tab: WorkspaceTab) => {
    if (tab === 'quiz' && currentReviewer && currentReviewer.questions.length === 0) {
      const quizRev = currentSubject?.reviewers.find(
        (r) =>
          r.name.toLowerCase().includes('quiz') ||
          r.name.toLowerCase().includes('multiple') ||
          r.questions.length > 0
      );
      if (quizRev) {
        setSelectedReviewerId(quizRev.id);
      }
    }
    setWorkspaceTab(tab);
  };

  const handleAddReviewers = (subjectId: string, newReviewers: Reviewer[]) => {
    if (!currentExam) return;
    setExams((prev) =>
      prev.map((ex) => {
        if (ex.id !== currentExam.id) return ex;
        return {
          ...ex,
          subjects: ex.subjects.map((sb) => {
            if (sb.id !== subjectId) return sb;
            return {
              ...sb,
              reviewers: [...newReviewers, ...sb.reviewers],
            };
          }),
        };
      })
    );
    if (newReviewers.length > 0) {
      setSelectedSubjectId(subjectId);
      setSelectedReviewerId(newReviewers[0].id);
      setWorkspaceTab(newReviewers[0].notes.length > 0 ? 'notes' : 'quiz');
    }
  };

  const handleAddSubject = (subject: Subject) => {
    if (!currentExam) return;
    setExams((prev) =>
      prev.map((ex) => {
        if (ex.id !== currentExam.id) return ex;
        return {
          ...ex,
          subjects: [...ex.subjects, subject],
        };
      })
    );
    setSelectedSubjectId(subject.id);
    if (subject.reviewers.length > 0) {
      setSelectedReviewerId(subject.reviewers[0].id);
    }
  };

  const handleUpdateScrollProgress = (progressPercent: number) => {
    if (!currentReviewer) return;
    setExams((prevExams) =>
      prevExams.map((ex) => {
        if (ex.id !== currentExam.id) return ex;
        return {
          ...ex,
          subjects: ex.subjects.map((sb) => {
            if (sb.id !== currentSubject.id) return sb;
            return {
              ...sb,
              reviewers: sb.reviewers.map((rv) => {
                if (rv.id !== currentReviewer.id) return rv;
                const maxProgress = Math.max(rv.notesScrollProgress || 0, progressPercent);
                return { ...rv, notesScrollProgress: maxProgress };
              }),
            };
          }),
        };
      })
    );
  };

  const handleUpdateQuizAccuracy = (accuracy: QuizAccuracyResult) => {
    if (!currentReviewer) return;
    setExams((prevExams) =>
      prevExams.map((ex) => {
        if (ex.id !== currentExam.id) return ex;
        return {
          ...ex,
          subjects: ex.subjects.map((sb) => {
            if (sb.id !== currentSubject.id) return sb;
            return {
              ...sb,
              reviewers: sb.reviewers.map((rv) => {
                if (rv.id !== currentReviewer.id) return rv;
                return { ...rv, quizAccuracy: accuracy };
              }),
            };
          }),
        };
      })
    );
  };

  const handleUpdateNotes = (notes: NoteItem[]) => {
    if (!currentReviewer) return;
    setExams((prevExams) =>
      prevExams.map((ex) => {
        if (ex.id !== currentExam.id) return ex;
        return {
          ...ex,
          subjects: ex.subjects.map((sb) => {
            if (sb.id !== currentSubject.id) return sb;
            return {
              ...sb,
              reviewers: sb.reviewers.map((rv) => {
                if (rv.id !== currentReviewer.id) return rv;
                return { ...rv, notes };
              }),
            };
          }),
        };
      })
    );
  };

  const handleUpdateQuestions = (questions: QuizQuestion[]) => {
    if (!currentReviewer) return;
    setExams((prevExams) =>
      prevExams.map((ex) => {
        if (ex.id !== currentExam.id) return ex;
        return {
          ...ex,
          subjects: ex.subjects.map((sb) => {
            if (sb.id !== currentSubject.id) return sb;
            return {
              ...sb,
              reviewers: sb.reviewers.map((rv) => {
                if (rv.id !== currentReviewer.id) return rv;
                return { ...rv, questions };
              }),
            };
          }),
        };
      })
    );
  };

  // Auth loading state
  if (isAuthLoading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-3 transition-colors"
        style={{ backgroundColor: theme.bgPage, color: theme.fontPrimary }}
      >
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-sm"
          style={{ backgroundColor: theme.primary }}
        >
          <Sparkles className="w-5 h-5 fill-white" />
        </div>
        <div className="flex items-center gap-2 text-xs font-medium" style={{ color: theme.fontMuted }}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: theme.primary }} />
          <span>Restoring your Bloomie session...</span>
        </div>
      </div>
    );
  }

  // Gate app behind Login Page when unauthenticated
  if (!user) {
    return <LoginPage />;
  }

  return (
    <div
      className="min-h-screen antialiased transition-colors"
      style={{ backgroundColor: theme.bgPage, color: theme.fontPrimary }}
    >
      {/* PAGE 1: HOME PAGE (EXAMS, SCHOOLWORKS, AI STUDY GUIDE) */}
      {pageView === 'home' && (
        <HomePage
          exams={exams}
          activeSection={homeSection}
          onChangeSection={setHomeSection}
          onSelectExam={handleSelectExam}
          onCreateExam={handleCreateExam}
          schoolworks={schoolworks}
          isLoadingSchoolworks={isLoadingSchoolworks}
          onRefreshSchoolworks={refreshSchoolworks}
          studyGuides={studyGuides}
          isLoadingGuides={isLoadingGuides}
          onRefreshGuides={refreshGuides}
          onSaveGuideAsReviewer={handleSaveGuideAsReviewer}
        />
      )}

      {/* PAGE 2: EXAM WORKSPACE PAGE (WITH RETRACTABLE SIDEBAR) */}
      {pageView === 'exam_workspace' && currentExam && (
        <div className="flex min-h-screen">
          {/* Retractable Desktop Sidebar */}
          <div
            className={`hidden md:block shrink-0 transition-all duration-300 ease-in-out ${
              isSidebarRetracted
                ? 'w-0 overflow-hidden opacity-0 pointer-events-none'
                : 'w-80 opacity-100'
            }`}
          >
            <ExamSidebar
              exam={currentExam}
              allExams={exams}
              activeSubjectId={currentSubject?.id || ''}
              activeReviewerId={currentReviewer?.id || ''}
              activeTab={workspaceTab}
              onSelectReviewer={handleSelectReviewer}
              onSelectExam={(examId, subjId, revId, prefTab) => {
                handleSelectExamAndReviewer(examId, subjId, revId, prefTab);
              }}
              onSelectTab={handleSwitchTab}
              onBackToHome={() => {
                setPageView('home');
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
              onToggleRetract={() => setIsSidebarRetracted(true)}
            />
          </div>

          {/* Mobile Overlay Drawer */}
          {isMobileDrawerOpen && (
            <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex md:hidden animate-in fade-in duration-150">
              <div
                className="w-80 max-w-[85vw] h-full shadow-2xl animate-in slide-in-from-left duration-200 border-r"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <ExamSidebar
                  exam={currentExam}
                  allExams={exams}
                  activeSubjectId={currentSubject?.id || ''}
                  activeReviewerId={currentReviewer?.id || ''}
                  activeTab={workspaceTab}
                  onSelectReviewer={(subjId, revId, prefTab) => {
                    handleSelectReviewer(subjId, revId, prefTab);
                    setIsMobileDrawerOpen(false);
                  }}
                  onSelectExam={(examId, subjId, revId, prefTab) => {
                    handleSelectExamAndReviewer(examId, subjId, revId, prefTab);
                    setIsMobileDrawerOpen(false);
                  }}
                  onSelectTab={(tab) => {
                    handleSwitchTab(tab);
                    setIsMobileDrawerOpen(false);
                  }}
                  onBackToHome={() => {
                    setIsMobileDrawerOpen(false);
                    setPageView('home');
                    window.scrollTo({ top: 0, behavior: 'instant' });
                  }}
                  onCloseMobileDrawer={() => setIsMobileDrawerOpen(false)}
                />
              </div>
              <div className="flex-1" onClick={() => setIsMobileDrawerOpen(false)} />
            </div>
          )}

          {/* Main Workspace Area */}
          <div className="flex-1 flex flex-col min-w-0 min-h-screen">
            <header
              className="h-14 px-3 sm:px-6 flex items-center justify-between border-b backdrop-blur-md sticky top-0 z-30 transition-colors"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
            >
              {/* Left Controls */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  onClick={() => setIsMobileDrawerOpen(true)}
                  className="md:hidden p-2 rounded-xl transition-colors cursor-pointer border active:scale-95"
                  style={{
                    backgroundColor: theme.isInverted ? 'rgba(255,255,255,0.06)' : theme.bgPage,
                    borderColor: theme.borderSubtle,
                    color: theme.fontPrimary,
                  }}
                  title="Open sidebar"
                  aria-label="Open sidebar"
                >
                  <Menu className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setIsSidebarRetracted(!isSidebarRetracted)}
                  className="hidden md:flex p-2 rounded-xl transition-colors cursor-pointer border"
                  style={{
                    backgroundColor: theme.isInverted ? 'rgba(255,255,255,0.06)' : theme.bgPage,
                    borderColor: theme.borderSubtle,
                    color: theme.fontPrimary,
                  }}
                  title={isSidebarRetracted ? 'Show sidebar' : 'Hide sidebar'}
                >
                  {isSidebarRetracted ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
                </button>

                <button
                  onClick={() => {
                    setPageView('home');
                    window.scrollTo({ top: 0, behavior: 'instant' });
                  }}
                  className="p-2 rounded-xl transition-colors cursor-pointer border active:scale-95"
                  style={{
                    backgroundColor: theme.isInverted ? 'rgba(255,255,255,0.06)' : theme.bgPage,
                    borderColor: theme.borderSubtle,
                    color: theme.fontPrimary,
                  }}
                  title="Return to home"
                  aria-label="Return to home"
                >
                  <Home className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setWorkspaceTab('overview')}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors"
                  style={{
                    backgroundColor: workspaceTab === 'overview' ? theme.primaryLight : theme.bgPage,
                    borderColor: workspaceTab === 'overview' ? theme.primaryBorder : theme.borderSubtle,
                    color: workspaceTab === 'overview' ? theme.primary : theme.fontPrimary,
                  }}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Overview</span>
                </button>
              </div>

              {/* Right Controls */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setAddModalSubjectId(currentSubject?.id);
                    setAddModalMode('source');
                    setAddModalOpen(true);
                  }}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1 cursor-pointer hover:opacity-95"
                  style={{ backgroundColor: theme.primary }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Add Source</span>
                </button>
                <PWAInstallButton variant="compact" />
                <ThemePicker />
                <UserMenu />
              </div>

              {/* Minimalistic Scroll Progress Bar */}
              <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-black/5 overflow-hidden pointer-events-none">
                <div
                  className="h-full transition-all duration-150 ease-out"
                  style={{
                    width: `${scrollPercent}%`,
                    backgroundColor: theme.primary,
                  }}
                />
              </div>
            </header>

            <main className="flex-1 pb-16">
              {workspaceTab === 'overview' && (
                <ExamOverviewView
                  exam={currentExam}
                  onSelectReviewerAndTab={handleSelectReviewerAndTab}
                  onOpenAddModal={(subjId, mode) => {
                    setAddModalSubjectId(subjId);
                    setAddModalMode(mode || 'source');
                    setAddModalOpen(true);
                  }}
                />
              )}

              {workspaceTab === 'notes' && currentReviewer && (
                <NotesView
                  currentReviewer={currentReviewer}
                  currentSubject={currentSubject}
                  allSubjects={currentExam.subjects}
                  examTitle={currentExam.title}
                  onUpdateNotes={handleUpdateNotes}
                  onSelectReviewerAndTab={handleSelectReviewerAndTab}
                  onNavigateToTab={(tab) =>
                    setWorkspaceTab(tab === 'dashboard' ? 'overview' : (tab as WorkspaceTab))
                  }
                  onUpdateScrollProgress={handleUpdateScrollProgress}
                />
              )}

              {workspaceTab === 'quiz' && currentReviewer && (
                <QuizView
                  currentReviewer={currentReviewer}
                  subjectName={currentSubject?.name}
                  currentSubject={currentSubject}
                  allSubjects={currentExam.subjects}
                  examTitle={currentExam.title}
                  onSelectReviewerAndTab={handleSelectReviewerAndTab}
                  onUpdateQuestions={handleUpdateQuestions}
                  onUpdateQuizAccuracy={handleUpdateQuizAccuracy}
                  onNavigateToTab={(tab) =>
                    setWorkspaceTab(tab === 'dashboard' ? 'overview' : (tab as WorkspaceTab))
                  }
                />
              )}

              {workspaceTab !== 'overview' && !currentReviewer && (
                <ExamOverviewView
                  exam={currentExam}
                  onSelectReviewerAndTab={handleSelectReviewerAndTab}
                  onOpenAddModal={(subjId, mode) => {
                    setAddModalSubjectId(subjId);
                    setAddModalMode(mode || 'source');
                    setAddModalOpen(true);
                  }}
                />
              )}
            </main>
          </div>

          {/* Wired AddSourceModal */}
          <AddSourceModal
            isOpen={addModalOpen}
            onClose={() => setAddModalOpen(false)}
            exam={currentExam}
            initialSubjectId={addModalSubjectId}
            initialMode={addModalMode}
            onAddReviewers={handleAddReviewers}
            onAddSubject={handleAddSubject}
          />
        </div>
      )}
      {/* Non-intrusive offline connectivity status pill */}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
