import React, { useState, useEffect } from 'react';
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
  ArrowLeft,
  Loader2,
  AlertCircle,
  KeyRound,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFlowerTheme } from '../context/ThemeContext';
import { ThemePicker } from './ThemePicker';

type AuthMode = 'login' | 'email_code' | 'register';

interface PendingOtpState {
  email: string;
  purpose: 'verify_email' | 'login_otp';
  deliveryMode: 'resend' | 'preview';
  devPreviewCode?: string;
}

export const LoginPage: React.FC = () => {
  const { theme } = useFlowerTheme();
  const { login, register, sendEmailCode, verifyEmailCode, rememberedEmail } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(rememberedEmail || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  // Email Authenticator (OTP) state
  const [pendingOtp, setPendingOtp] = useState<PendingOtpState | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      if (mode === 'login') {
        const res = await login(cleanEmail, password, rememberMe);
        if (res.requiresVerification) {
          setPendingOtp({
            email: res.email || cleanEmail,
            purpose: res.purpose || 'verify_email',
            deliveryMode: res.deliveryMode || 'preview',
            devPreviewCode: res.devPreviewCode,
          });
          setOtpCode('');
          setResendCooldown(25);
        }
      } else if (mode === 'register') {
        const res = await register(name.trim(), cleanEmail, password, rememberMe);
        if (res.requiresVerification) {
          setPendingOtp({
            email: res.email || cleanEmail,
            purpose: 'verify_email',
            deliveryMode: res.deliveryMode || 'preview',
            devPreviewCode: res.devPreviewCode,
          });
          setOtpCode('');
          setResendCooldown(25);
        }
      } else if (mode === 'email_code') {
        const res = await sendEmailCode(cleanEmail, 'login_otp');
        setPendingOtp({
          email: cleanEmail,
          purpose: 'login_otp',
          deliveryMode: res.deliveryMode,
          devPreviewCode: res.devPreviewCode,
        });
        setOtpCode('');
        setResendCooldown(25);
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOtp) return;
    setError('');
    setInfoMsg('');

    const cleanCode = otpCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyEmailCode(pendingOtp.email, cleanCode, pendingOtp.purpose, rememberMe);
    } catch (err: any) {
      setError(err?.message || 'Verification failed. Please check your code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (!pendingOtp || resendCooldown > 0) return;
    setError('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const res = await sendEmailCode(pendingOtp.email, pendingOtp.purpose);
      setPendingOtp({
        ...pendingOtp,
        deliveryMode: res.deliveryMode,
        devPreviewCode: res.devPreviewCode,
      });
      setResendCooldown(25);
      setInfoMsg('A fresh 6-digit code has been sent.');
    } catch (err: any) {
      setError(err?.message || 'Could not resend code.');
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
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs"
            style={{ backgroundColor: theme.primary }}
          >
            <Sparkles className="w-4 h-4 fill-white" />
          </div>
          <span className="font-serif text-lg sm:text-xl font-bold tracking-tight">
            Bloomie<span style={{ color: theme.primary }}>.</span>
          </span>
        </div>
        <ThemePicker />
      </header>

      {/* Main Split Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-10 flex items-start sm:items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center">
          {/* Auth Card (First on phones so keyboard never obscures Sign In) */}
          <div className="lg:col-span-5 lg:order-2">
            <div
              className="rounded-3xl p-5 sm:p-8 border shadow-sm space-y-5"
              style={{
                backgroundColor: theme.bgCard,
                borderColor: theme.borderSubtle,
              }}
            >
              {pendingOtp ? (
                /* EMAIL AUTHENTICATOR VERIFICATION STEP */
                <div className="space-y-5">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingOtp(null);
                      setError('');
                      setInfoMsg('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:opacity-80"
                    style={{ color: theme.fontMuted }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>

                  <div className="space-y-1.5">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center mb-2"
                      style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                    >
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <h1 className="font-serif text-2xl font-bold tracking-tight">
                      {pendingOtp.purpose === 'verify_email'
                        ? 'Verify your email'
                        : 'Check your email'}
                    </h1>
                    <p id="otp-format-hint" className="text-xs leading-relaxed" style={{ color: theme.fontMuted }}>
                      Enter the 6-digit authenticator code sent to{' '}
                      <strong style={{ color: theme.fontPrimary }}>{pendingOtp.email}</strong>.
                    </p>
                  </div>

                  {/* Preview Mode Helper when RESEND_API_KEY is not configured yet */}
                  {pendingOtp.deliveryMode === 'preview' && pendingOtp.devPreviewCode && (
                    <div
                      className="rounded-2xl p-3.5 border space-y-1.5"
                      style={{
                        backgroundColor: theme.primaryLight,
                        borderColor: theme.primaryBorder,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold" style={{ color: theme.primary }}>
                          Local Preview Code
                        </span>
                        <button
                          type="button"
                          onClick={() => setOtpCode(pendingOtp.devPreviewCode || '')}
                          className="text-[11px] font-semibold underline cursor-pointer"
                          style={{ color: theme.primary }}
                        >
                          Auto-fill
                        </button>
                      </div>
                      <p className="font-mono text-lg font-bold tracking-[0.35em]" style={{ color: theme.fontPrimary }}>
                        {pendingOtp.devPreviewCode}
                      </p>
                      <p className="text-[10px] leading-snug" style={{ color: theme.fontMuted }}>
                        Add <code className="font-mono">RESEND_API_KEY</code> in <code className="font-mono">.env.local</code> to send live emails to real inboxes.
                      </p>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="rounded-2xl px-3.5 py-3 text-xs font-medium flex items-start gap-2.5 border bg-rose-500/10 border-rose-500/30 text-rose-600"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {infoMsg && (
                    <div
                      role="status"
                      className="rounded-2xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border bg-emerald-500/10 border-emerald-500/30 text-emerald-700"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{infoMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="email-otp-input"
                        className="block text-xs font-semibold"
                        style={{ color: theme.fontPrimary }}
                      >
                        6-digit authenticator code
                      </label>
                      <input
                        id="email-otp-input"
                        name="otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="\d{6}"
                        maxLength={6}
                        enterKeyHint="done"
                        aria-describedby="otp-format-hint"
                        required
                        autoFocus
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full rounded-2xl px-4 py-3.5 text-center font-mono text-xl font-bold tracking-[0.45em] border outline-none transition-all focus:ring-2 min-h-[54px]"
                        style={{
                          backgroundColor: theme.bgPage,
                          borderColor: theme.borderSubtle,
                          color: theme.fontPrimary,
                        }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || otpCode.length < 6}
                      className="w-full py-3.5 px-4 rounded-xl text-sm font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 min-h-[48px]"
                      style={{ backgroundColor: theme.primary }}
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <span>Verify & Continue</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span style={{ color: theme.fontMuted }}>Didn&apos;t receive a code?</span>
                      <button
                        type="button"
                        disabled={resendCooldown > 0 || submitting}
                        onClick={handleResendOtp}
                        className="font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        style={{ color: theme.primary }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                /* PRIMARY SIGN IN / EMAIL CODE / CREATE ACCOUNT STEP */
                <>
                  {/* Mode Switcher Tabs */}
                  <div
                    className="grid grid-cols-3 p-1 rounded-2xl border gap-1"
                    style={{
                      backgroundColor: theme.bgPage,
                      borderColor: theme.borderSubtle,
                    }}
                  >
                    {[
                      { id: 'login', label: 'Password' },
                      { id: 'email_code', label: 'Email Code' },
                      { id: 'register', label: 'Sign Up' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setMode(tab.id as AuthMode);
                          setError('');
                        }}
                        className="py-2.5 sm:py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                        style={{
                          backgroundColor: mode === tab.id ? theme.bgCard : 'transparent',
                          color: mode === tab.id ? theme.primary : theme.fontMuted,
                          boxShadow: mode === tab.id ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <h1 className="font-serif text-2xl font-bold tracking-tight">
                      {mode === 'login'
                        ? 'Welcome back'
                        : mode === 'email_code'
                          ? 'Email Authenticator'
                          : 'Create your account'}
                    </h1>
                    <p className="text-xs leading-relaxed" style={{ color: theme.fontMuted }}>
                      {mode === 'login'
                        ? 'Sign in to access your synced exams, schoolworks, and AI study guides.'
                        : mode === 'email_code'
                          ? 'Get a one-time 6-digit code sent to your email for passwordless sign-in.'
                          : 'Sign up and verify your email to sync your Bloomie workspace to Neon.'}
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

                  <form onSubmit={handlePrimarySubmit} className="space-y-4">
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
                            className="w-full rounded-xl pl-10 pr-3.5 py-3 sm:py-2.5 text-base sm:text-sm border outline-none transition-all focus:ring-2 min-h-[46px]"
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
                          enterKeyHint={mode === 'email_code' ? 'done' : 'next'}
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@school.edu"
                          className="w-full rounded-xl pl-10 pr-3.5 py-3 sm:py-2.5 text-base sm:text-sm border outline-none transition-all focus:ring-2 min-h-[46px]"
                          style={{
                            backgroundColor: theme.bgPage,
                            borderColor: theme.borderSubtle,
                            color: theme.fontPrimary,
                          }}
                        />
                      </div>
                    </div>

                    {mode !== 'email_code' && (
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
                            className="w-full rounded-xl pl-10 pr-12 py-3 sm:py-2.5 text-base sm:text-sm border outline-none transition-all focus:ring-2 min-h-[46px]"
                            style={{
                              backgroundColor: theme.bgPage,
                              borderColor: theme.borderSubtle,
                              color: theme.fontPrimary,
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-lg hover:opacity-80 cursor-pointer"
                            style={{ color: theme.fontMuted }}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Remember Me */}
                    <div className="flex items-center justify-between pt-0.5">
                      <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none py-1">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="rounded border w-4 h-4 accent-current cursor-pointer"
                          style={{ accentColor: theme.primary }}
                        />
                        <span style={{ color: theme.fontBody }}>Keep me signed in (30 days)</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 px-4 rounded-xl text-sm font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[48px]"
                      style={{ backgroundColor: theme.primary }}
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>
                            {mode === 'login'
                              ? 'Signing in...'
                              : mode === 'email_code'
                                ? 'Sending code...'
                                : 'Creating account...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>
                            {mode === 'login'
                              ? 'Sign In'
                              : mode === 'email_code'
                                ? 'Send 6-Digit Email Code'
                                : 'Create Account & Verify Email'}
                          </span>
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
                    <span>Email Authenticator + Neon Lakebase Postgres</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Hero Showcase (Compact on phones, spacious on desktop) */}
          <div className="lg:col-span-7 lg:order-1 space-y-5 pb-6 lg:pb-0">
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold border"
              style={{
                backgroundColor: theme.primaryLight,
                borderColor: theme.primaryBorder,
                color: theme.primary,
              }}
            >
              <span>{theme.flower}</span>
              <span>Calm Study Workspace · Gemini AI & Neon</span>
            </div>

            <div className="space-y-2.5">
              <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.14]">
                A serene home for your schoolworks, notes, and{' '}
                <span style={{ color: theme.primary }}>AI study guides.</span>
              </h2>
              <p className="text-xs sm:text-base leading-relaxed max-w-xl" style={{ color: theme.fontBody }}>
                Upload lecture handouts, lab reports, or assignments, generate structured AI study guides with
                flashcards and practice quizzes, and stay synced across phone and desktop.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {[
                {
                  icon: Upload,
                  title: 'Schoolworks Vault',
                  desc: 'Upload PDFs, images, and notes organized by subject.',
                },
                {
                  icon: Brain,
                  title: 'AI Study Guides',
                  desc: 'High-yield summaries, flashcards, and self-check quizzes.',
                },
                {
                  icon: BookOpen,
                  title: 'Exam Reviewers',
                  desc: 'Distraction-free notes, diagrams, and quiz matrices.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl p-4 border flex sm:flex-col items-start gap-3 sm:gap-2"
                    style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
                  >
                    <div
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5">
                      <h3 className="font-serif text-sm font-bold">{item.title}</h3>
                      <p className="text-xs leading-relaxed" style={{ color: theme.fontMuted }}>
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
