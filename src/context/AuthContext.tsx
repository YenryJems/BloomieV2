import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi, AuthUser } from '../services/api';

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  rememberedEmail: string;
  login: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  register: (name: string, email: string, password: string, rememberMe: boolean) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (name: string, avatarColor?: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  rememberedEmail: '',
  login: async () => {},
  register: async () => {},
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

  const refreshUser = useCallback(async () => {
    try {
      const res = await authApi.me();
      if (res.authenticated && res.user) {
        setUser(res.user);
        try {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, res.user.email);
          setRememberedEmail(res.user.email);
        } catch {}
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

  const login = async (email: string, password: string, rememberMe: boolean) => {
    const res = await authApi.login({ email, password, rememberMe });
    setUser(res.user);
    try {
      if (rememberMe) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, res.user.email);
        setRememberedEmail(res.user.email);
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        setRememberedEmail('');
      }
    } catch {}
  };

  const register = async (name: string, email: string, password: string, rememberMe: boolean) => {
    const res = await authApi.register({ name, email, password, rememberMe });
    setUser(res.user);
    try {
      if (rememberMe) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, res.user.email);
        setRememberedEmail(res.user.email);
      }
    } catch {}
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
