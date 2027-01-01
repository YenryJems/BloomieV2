import React, { useState, useRef, useEffect } from 'react';
import { LogOut, Database, User as UserIcon, ChevronDown, BadgeCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFlowerTheme } from '../context/ThemeContext';

export const UserMenu: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme } = useFlowerTheme();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (!user) return null;

  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      setOpen(false);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border text-xs font-semibold transition-all cursor-pointer hover:opacity-90 active:scale-95"
        style={{
          backgroundColor: theme.bgCard,
          borderColor: theme.borderSubtle,
          color: theme.fontPrimary,
        }}
        aria-label="Account menu"
      >
        <span
          className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
          style={{ backgroundColor: user.avatarColor || theme.primary }}
        >
          {initials || <UserIcon className="w-3 h-3" />}
        </span>
        <span className="hidden sm:inline max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
        <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-60 rounded-2xl border shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100"
          style={{
            backgroundColor: theme.bgCard,
            borderColor: theme.primaryBorder,
            color: theme.fontPrimary,
          }}
        >
          <div className="px-3 py-2.5 border-b space-y-0.5" style={{ borderColor: theme.borderSubtle }}>
            <p className="text-xs font-bold truncate">{user.name}</p>
            <p className="text-[11px] truncate" style={{ color: theme.fontMuted }}>
              {user.email}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              {user.emailVerified && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                  <BadgeCheck className="w-3 h-3" />
                  <span>Verified Email</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                <Database className="w-3 h-3" />
                <span>Neon Sync</span>
              </span>
            </div>
          </div>

          <div className="pt-1.5">
            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
