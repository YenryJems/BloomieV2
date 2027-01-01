import React, { useState } from 'react';
import {
  Sparkles,
  Search,
  ArrowRight,
  BookOpen,
  Brain,
  Plus,
  X,
  FileText,
  GraduationCap,
  Upload,
} from 'lucide-react';
import { Exam } from '../types';
import { useFlowerTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ThemePicker } from './ThemePicker';
import { UserMenu } from './UserMenu';
import { formatScientificText } from '../utils/textFormatter';
import { GcashSupportCard } from './GcashSupportCard';
import { StudyGuideGeneratorView } from './StudyGuideGeneratorView';
import { SchoolworkItem, SavedStudyGuide } from '../services/api';
import { PWAInstallButton } from './PWAInstallButton';

export type HomeSection = 'exams' | 'study_guide';

interface HomePageProps {
  exams: Exam[];
  activeSection: HomeSection;
  onChangeSection: (section: HomeSection) => void;
  onSelectExam: (examId: string) => void;
  onCreateExam: (title: string, code: string, description: string) => void;
  schoolworks: SchoolworkItem[];
  isLoadingSchoolworks: boolean;
  onRefreshSchoolworks: () => Promise<void>;
  studyGuides: SavedStudyGuide[];
  isLoadingGuides: boolean;
  onRefreshGuides: () => Promise<void>;
  onSaveGuideAsReviewer: (guide: SavedStudyGuide) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  exams,
  activeSection,
  onChangeSection,
  onSelectExam,
  onCreateExam,
  schoolworks,
  onRefreshSchoolworks,
  studyGuides,
  isLoadingGuides,
  onRefreshGuides,
  onSaveGuideAsReviewer,
}) => {
  const { theme } = useFlowerTheme();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewExamOpen, setIsNewExamOpen] = useState(false);
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamCode, setNewExamCode] = useState('');
  const [newExamDesc, setNewExamDesc] = useState('');

  const handleCreateExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExamTitle.trim()) return;
    onCreateExam(newExamTitle.trim(), newExamCode.trim(), newExamDesc.trim());
    setNewExamTitle('');
    setNewExamCode('');
    setNewExamDesc('');
    setIsNewExamOpen(false);
  };

  const filteredExams = exams.filter((e) => {
    const cleanSearch = searchQuery.toLowerCase().trim();
    if (!cleanSearch) return true;

    return (
      e.title.toLowerCase().includes(cleanSearch) ||
      (e.code && e.code.toLowerCase().includes(cleanSearch)) ||
      e.description.toLowerCase().includes(cleanSearch) ||
      e.subjects.some((s) => s.name.toLowerCase().includes(cleanSearch))
    );
  });

  const firstName = user?.name?.split(' ')[0] || 'Student';

  const navItems: { id: HomeSection; label: string; icon: React.FC<any>; count?: number }[] = [
    { id: 'exams', label: 'Exams', icon: BookOpen, count: exams.length },
    { id: 'study_guide', label: 'AI Study Guide', icon: Brain, count: studyGuides.length },
  ];

  return (
    <div
      className="min-h-screen antialiased flex flex-col"
      style={{ backgroundColor: theme.bgPage, color: theme.fontPrimary }}
    >
      {/* Clean Sticky Top Navigation Bar (no install button clutter here) */}
      <header
        className="h-14 sm:h-16 px-3.5 sm:px-8 flex items-center justify-between gap-2 sm:gap-3 border-b backdrop-blur-md sticky top-0 z-30"
        style={{ borderColor: theme.borderSubtle, backgroundColor: `${theme.bgCard}E6` }}
      >
        <div className="flex items-center gap-6 min-w-0">
          <button
            type="button"
            onClick={() => onChangeSection('exams')}
            className="flex items-center gap-2.5 cursor-pointer shrink-0"
          >
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: theme.primary }}
            >
              <Sparkles className="w-4 h-4 fill-white" />
            </div>
            <span className="font-serif text-xl font-bold tracking-tight">
              Bloomie<span style={{ color: theme.primary }}>.</span>
            </span>
          </button>

          {/* Desktop 2-Tab Switcher */}
          <nav
            className="hidden md:flex items-center gap-1 p-1 rounded-2xl border"
            style={{ backgroundColor: theme.bgPage, borderColor: theme.borderSubtle }}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeSection(item.id)}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.bgCard : 'transparent',
                    color: active ? theme.primary : theme.fontMuted,
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && (
                    <span
                      className="text-[10px] px-1.5 py-0.2 rounded-full"
                      style={{
                        backgroundColor: active ? theme.primaryLight : 'transparent',
                        color: active ? theme.primary : theme.fontMuted,
                      }}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <ThemePicker />
          <UserMenu />
        </div>
      </header>

      {/* Main Container (generous bottom padding on phone for fixed bottom tab bar) */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-7 pb-24 md:pb-10 space-y-5 sm:space-y-6">
        {/* SECTION 1: EXAMS HOMEPAGE */}
        {activeSection === 'exams' && (
          <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-200">
            {/* Install App Banner — ONLY upfront on the homepage */}
            <PWAInstallButton variant="banner" />

            {/* Personalized Greeting & Single Effortless CTA */}
            <section
              className="rounded-3xl p-5 sm:p-7 border shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: theme.primary }}>
                  <span>{theme.flower}</span>
                  <span>Welcome back, {firstName}</span>
                </div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
                  Upload schoolwork, get notes &amp; practice exams.
                </h1>
                <p className="text-xs sm:text-sm max-w-xl" style={{ color: theme.fontMuted }}>
                  {exams.length} exam workspaces and {studyGuides.length} AI study guide{studyGuides.length === 1 ? '' : 's'} synced to your account.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onChangeSection('study_guide')}
                className="w-full md:w-auto px-5 py-3.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 min-h-[46px]"
                style={{ backgroundColor: theme.primary }}
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>Upload &amp; Generate Study Guide</span>
              </button>
            </section>

            {/* Exams Header & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <GraduationCap className="w-5 h-5" style={{ color: theme.primary }} />
                <h2 className="font-serif text-xl sm:text-2xl font-bold">Exams</h2>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 opacity-45 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search exams..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="border rounded-xl pl-8 pr-3 py-2 text-xs outline-none w-full sm:w-56 transition-all"
                    style={{
                      backgroundColor: theme.bgCard,
                      borderColor: theme.borderSubtle,
                      color: theme.fontPrimary,
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setIsNewExamOpen(true)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 shrink-0 cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: theme.primaryLight,
                    borderColor: theme.primaryBorder,
                    color: theme.primary,
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            </div>

            {/* Exams Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredExams.map((exam) => {
                const reviewerCount = exam.subjects.reduce((acc, s) => acc + s.reviewers.length, 0);
                const completedQuizzes = exam.subjects
                  .flatMap((s) => s.reviewers)
                  .filter((r) => r.quizAccuracy?.completed);
                const avgScore =
                  completedQuizzes.length > 0
                    ? Math.round(
                        completedQuizzes.reduce((acc, r) => acc + (r.quizAccuracy?.scorePercent || 0), 0) /
                          completedQuizzes.length
                      )
                    : null;

                return (
                  <div
                    key={exam.id}
                    onClick={() => onSelectExam(exam.id)}
                    className="rounded-2xl p-5 sm:p-6 border hover:shadow-sm active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-4 group"
                    style={{
                      backgroundColor: theme.bgCard,
                      borderColor: theme.borderSubtle,
                    }}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        {exam.code ? (
                          <span
                            className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg shrink-0"
                            style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                          >
                            {exam.code}
                          </span>
                        ) : (
                          <span />
                        )}
                        {avgScore !== null && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/25">
                            Avg {avgScore}%
                          </span>
                        )}
                      </div>

                      <h3 className="font-serif text-lg sm:text-xl font-bold group-hover:underline leading-snug break-words">
                        {formatScientificText(exam.title)}
                      </h3>

                      {exam.description && (
                        <p className="text-xs leading-relaxed line-clamp-2 break-words" style={{ color: theme.fontMuted }}>
                          {formatScientificText(exam.description)}
                        </p>
                      )}
                    </div>

                    <div
                      className="flex items-center justify-between text-xs pt-3 border-t"
                      style={{ borderColor: theme.borderSubtle }}
                    >
                      <span className="text-[11px] flex items-center gap-1.5" style={{ color: theme.fontMuted }}>
                        <FileText className="w-3.5 h-3.5" />
                        <span>
                          {reviewerCount} study material{reviewerCount === 1 ? '' : 's'}
                        </span>
                      </span>

                      <span
                        className="font-semibold text-xs flex items-center gap-1 group-hover:translate-x-0.5 transition-transform shrink-0"
                        style={{ color: theme.primary }}
                      >
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Collapsible Support Card */}
            <div className="pt-2">
              <GcashSupportCard />
            </div>
          </div>
        )}

        {/* SECTION 2: UNIFIED UPLOAD + AI STUDY GUIDE */}
        {activeSection === 'study_guide' && (
          <StudyGuideGeneratorView
            schoolworks={schoolworks}
            studyGuides={studyGuides}
            isLoadingGuides={isLoadingGuides}
            onRefreshSchoolworks={onRefreshSchoolworks}
            onRefreshGuides={onRefreshGuides}
            onSaveAsExamReviewer={onSaveGuideAsReviewer}
          />
        )}
      </main>

      {/* New Exam Modal */}
      {isNewExamOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsNewExamOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 border shadow-2xl space-y-4 pb-safe"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">Create Exam Workspace</h3>
              <button
                type="button"
                onClick={() => setIsNewExamOpen(false)}
                className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
                style={{ color: theme.fontMuted }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExamSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="new-exam-title" className="block text-xs font-semibold">
                  Exam / Course Title *
                </label>
                <input
                  id="new-exam-title"
                  type="text"
                  required
                  value={newExamTitle}
                  onChange={(e) => setNewExamTitle(e.target.value)}
                  placeholder="e.g. Organic Chemistry Midterm"
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm border outline-none"
                  style={{
                    backgroundColor: theme.bgPage,
                    borderColor: theme.borderSubtle,
                    color: theme.fontPrimary,
                  }}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-exam-code" className="block text-xs font-semibold">
                  Course Code (optional)
                </label>
                <input
                  id="new-exam-code"
                  type="text"
                  value={newExamCode}
                  onChange={(e) => setNewExamCode(e.target.value)}
                  placeholder="e.g. CHEM 201"
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm border outline-none"
                  style={{
                    backgroundColor: theme.bgPage,
                    borderColor: theme.borderSubtle,
                    color: theme.fontPrimary,
                  }}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-exam-desc" className="block text-xs font-semibold">
                  Description (optional)
                </label>
                <textarea
                  id="new-exam-desc"
                  rows={2}
                  value={newExamDesc}
                  onChange={(e) => setNewExamDesc(e.target.value)}
                  placeholder="Topics covered in this exam..."
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm border outline-none resize-none"
                  style={{
                    backgroundColor: theme.bgPage,
                    borderColor: theme.borderSubtle,
                    color: theme.fontPrimary,
                  }}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewExamOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: theme.borderSubtle, color: theme.fontMuted }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: theme.primary }}
                >
                  Create Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clean 2-Tab Fixed Bottom Navigation Bar on Mobile Phones */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t backdrop-blur-lg pb-safe"
        style={{
          backgroundColor: `${theme.bgCard}F2`,
          borderColor: theme.borderSubtle,
        }}
      >
        <div className="grid grid-cols-2 px-3 pt-1.5 pb-1 gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeSection(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="relative flex flex-col items-center justify-center gap-1 py-2 rounded-2xl transition-all active:scale-95 cursor-pointer"
                style={{
                  backgroundColor: active ? theme.primaryLight : 'transparent',
                  color: active ? theme.primary : theme.fontMuted,
                }}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className="absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center"
                      style={{
                        backgroundColor: active ? theme.primary : theme.borderSubtle,
                        color: active ? '#FFFFFF' : theme.fontPrimary,
                      }}
                    >
                      {item.count > 99 ? '99+' : item.count}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
