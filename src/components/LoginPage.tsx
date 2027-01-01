import React, { useState } from 'react';
import {
  Sparkles,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  Upload,
  BookOpen,
  Brain,
  ShieldCheck,
  ArrowRight,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFlowerTheme } from '../context/ThemeContext';
import { ThemePicker } from './ThemePicker';

export const LoginPage: React.FC = () => {
  const { theme } = useFlowerTheme();
  const { login, register, rememberedEmail } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(rememberedEmail || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email.trim(), password, rememberMe);
      } else {
        await register(name.trim(), email.trim(), password, rememberMe);
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col transition-colors"
      style={{ backgroundColor: theme.bgPage, color: theme.fontPrimary }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs"
            style={{ backgroundColor: theme.primary }}
          >
            <Sparkles className="w-4 h-4 fill-white" />
          </div>
          <span className="font-serif text-xl font-bold tracking-tight">
            Bloomie<span style={{ color: theme.primary }}>.</span>
          </span>
        </div>
        <ThemePicker />
      </header>

      {/* Main Split Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Auth Card (Placed first on mobile so keyboard never obscures Sign in button) */}
          <div className="lg:col-span-5 lg:order-2">
            <div
              className="rounded-3xl p-6 sm:p-8 border shadow-sm space-y-6"
              style={{
                backgroundColor: theme.bgCard,
                borderColor: theme.borderSubtle,
              }}
            >
              {/* Mode Switcher Tabs */}
              <div
                className="grid grid-cols-2 p-1 rounded-2xl border"
                style={{
                  backgroundColor: theme.bgPage,
                  borderColor: theme.borderSubtle,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  style={{
                    backgroundColor: mode === 'login' ? theme.bgCard : 'transparent',
                    color: mode === 'login' ? theme.primary : theme.fontMuted,
                    boxShadow: mode === 'login' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  style={{
                    backgroundColor: mode === 'register' ? theme.bgCard : 'transparent',
                    color: mode === 'register' ? theme.primary : theme.fontMuted,
                    boxShadow: mode === 'register' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                  }}
                >
                  Create Account
                </button>
              </div>

              <div className="space-y-1">
                <h1 className="font-serif text-2xl font-bold tracking-tight">
                  {mode === 'login' ? 'Welcome back' : 'Start studying smarter'}
                </h1>
                <p className="text-xs leading-relaxed" style={{ color: theme.fontMuted }}>
                  {mode === 'login'
                    ? 'Sign in to access your synced exams, schoolworks, and AI study guides.'
                    : 'Create your personal Bloomie workspace synced securely to Neon Postgres.'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl px-3.5 py-3 text-xs font-medium flex items-start gap-2.5 border bg-rose-500/10 border-rose-500/30 text-rose-600"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="full-name"
                      className="block text-xs font-semibold"
                      style={{ color: theme.fontPrimary }}
                    >
                      Full name
                    </label>
                    <div className="relative">
                      <User
                        className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: theme.fontMuted }}
                      />
                      <input
                        id="full-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="next"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Alex Rivera"
                        className="w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm border outline-none transition-all focus:ring-2"
                        style={{
                          backgroundColor: theme.bgPage,
                          borderColor: theme.borderSubtle,
                          color: theme.fontPrimary,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="email"
                    className="block text-xs font-semibold"
                    style={{ color: theme.fontPrimary }}
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: theme.fontMuted }}
                    />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="username"
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@school.edu"
                      className="w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm border outline-none transition-all focus:ring-2"
                      style={{
                        backgroundColor: theme.bgPage,
                        borderColor: theme.borderSubtle,
                        color: theme.fontPrimary,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={mode === 'login' ? 'current-password' : 'new-password'}
                    className="block text-xs font-semibold"
                    style={{ color: theme.fontPrimary }}
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: theme.fontMuted }}
                    />
                    <input
                      id={mode === 'login' ? 'current-password' : 'new-password'}
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      enterKeyHint="done"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'login' ? 'Enter your password' : 'At least 6 characters'}
                      className="w-full rounded-xl pl-10 pr-11 py-2.5 text-sm border outline-none transition-all focus:ring-2"
                      style={{
                        backgroundColor: theme.bgPage,
                        borderColor: theme.borderSubtle,
                        color: theme.fontPrimary,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:opacity-80 cursor-pointer"
                      style={{ color: theme.fontMuted }}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Remember Me */}
                <div className="flex items-center justify-between pt-0.5">
                  <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border w-3.5 h-3.5 accent-current cursor-pointer"
                      style={{ accentColor: theme.primary }}
                    />
                    <span style={{ color: theme.fontBody }}>Keep me signed in (30 days)</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: theme.primary }}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
                    </>
                  ) : (
                    <>
                      <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div
                className="pt-4 border-t flex items-center justify-center gap-2 text-[11px]"
                style={{ borderColor: theme.borderSubtle, color: theme.fontMuted }}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: theme.primary }} />
                <span>Encrypted sessions backed by Neon Lakebase Postgres</span>
              </div>
            </div>
          </div>

          {/* Right/Left Hero Showcase */}
          <div className="lg:col-span-7 lg:order-1 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border"
              style={{
                backgroundColor: theme.primaryLight,
                borderColor: theme.primaryBorder,
                color: theme.primary,
              }}
            >
              <span>{theme.flower}</span>
              <span>Calm Academic Workspace · Powered by Gemini & Neon</span>
            </div>

            <div className="space-y-3">
              <h2 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12]">
                A serene home for your schoolworks, notes, and{' '}
                <span style={{ color: theme.primary }}>AI study guides.</span>
              </h2>
              <p className="text-sm sm:text-base leading-relaxed max-w-xl" style={{ color: theme.fontBody }}>
                Upload lecture handouts, lab reports, or assignments, generate structured AI study guides with
                flashcards and practice quizzes, and pick up right where you left off.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
              <div
                className="rounded-2xl p-4 border space-y-2"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                >
                  <Upload className="w-4 h-4" />
                </div>
                <h3 className="font-serif text-sm font-bold">Schoolworks Vault</h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.fontMuted }}>
                  Upload PDFs, images, and notes organized by subject and category.
                </p>
              </div>

              <div
                className="rounded-2xl p-4 border space-y-2"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                >
                  <Brain className="w-4 h-4" />
                </div>
                <h3 className="font-serif text-sm font-bold">AI Study Guides</h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.fontMuted }}>
                  Turn any schoolwork into high-yield summaries, flashcards, and self-checks.
                </p>
              </div>

              <div
                className="rounded-2xl p-4 border space-y-2"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                >
                  <BookOpen className="w-4 h-4" />
                </div>
                <h3 className="font-serif text-sm font-bold">Exam Reviewers</h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.fontMuted }}>
                  Distraction-free lecture notes, diagrams, and interactive quiz matrices.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
