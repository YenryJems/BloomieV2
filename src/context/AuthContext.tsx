import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi, AuthUser, AuthResponse } from '../services/api';

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  rememberedEmail: string;
  login: (email: string, password: string, rememberMe: boolean) => Promise<AuthResponse>;
  register: (name: string, email: string, password: string, rememberMe: boolean) => Promise<AuthResponse>;
  sendEmailCode: (email: string, purpose: 'verify_email' | 'login_otp') => Promise<{
    deliveryMode: 'gmail' | 'resend' | 'preview';
    devPreviewCode?: string;
    expiresInMinutes: number;
  }>;
  verifyEmailCode: (
    email: string,
    code: string,
    purpose: 'verify_email' | 'login_otp',
    rememberMe: boolean
  ) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (name: string, avatarColor?: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  rememberedEmail: '',
  login: async () => ({ authenticated: false }),
  register: async () => ({ authenticated: false }),
  sendEmailCode: async () => ({ deliveryMode: 'preview', expiresInMinutes: 10 }),
  verifyEmailCode: async () => {},
  logout: async () => {},
  updateProfile: async () => {},
  refreshUser: async () => {},
});

const REMEMBERED_EMAIL_KEY = 'bloomie_remembered_email';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [rememberedEmail, setRememberedEmail] = useState<string>(() => {
    try {
      return localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });

  const persistRememberedEmail = (email: string, rememberMe: boolean) => {
    try {
      if (rememberMe) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
        setRememberedEmail(email);
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        setRememberedEmail('');
      }
    } catch {}
  };

  const refreshUser = useCallback(async () => {
    try {
      const res = await authApi.me();
      if (res.authenticated && res.user) {
        setUser(res.user);
        persistRememberedEmail(res.user.email, true);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string, rememberMe: boolean): Promise<AuthResponse> => {
    const res = await authApi.login({ email, password, rememberMe });
    if (res.authenticated && res.user) {
      setUser(res.user);
      persistRememberedEmail(res.user.email, rememberMe);
    }
    return res;
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    rememberMe: boolean
  ): Promise<AuthResponse> => {
    const res = await authApi.register({ name, email, password, rememberMe });
    if (res.authenticated && res.user) {
      setUser(res.user);
      persistRememberedEmail(res.user.email, rememberMe);
    }
    return res;
  };

  const sendEmailCode = async (email: string, purpose: 'verify_email' | 'login_otp') => {
    const res = await authApi.sendEmailCode({ email, purpose });
    return {
      deliveryMode: res.deliveryMode,
      devPreviewCode: res.devPreviewCode,
      expiresInMinutes: res.expiresInMinutes,
    };
  };

  const verifyEmailCode = async (
    email: string,
    code: string,
    purpose: 'verify_email' | 'login_otp',
    rememberMe: boolean
  ) => {
    const res = await authApi.verifyEmailCode({ email, code, purpose, rememberMe });
    setUser(res.user);
    persistRememberedEmail(res.user.email, rememberMe);
  };

  const logout = async () => {
    await authApi.logout();
    setUser(null);
  };

  const updateProfile = async (name: string, avatarColor?: string) => {
    const res = await authApi.updateProfile({ name, avatarColor });
    setUser(res.user);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        rememberedEmail,
        login,
        register,
        sendEmailCode,
        verifyEmailCode,
        logout,
        updateProfile,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
