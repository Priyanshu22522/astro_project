import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as authApi from '../api/auth';
import * as usersApi from '../api/users';
import { useLanguage } from './LanguageContext';
import {
  clearStoredTokens,
  getRefreshToken,
  registerAuthClearedHandler,
  setAccessToken,
  setRefreshToken,
  silentRefreshSession,
} from '../api/client';

const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const { setLanguage } = useLanguage();
  const [user, setUser] = useState(null);
  const [birthProfile, setBirthProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearLocalSession = useCallback(() => {
    clearStoredTokens();
    setUser(null);
    setBirthProfile(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    registerAuthClearedHandler(clearLocalSession);
    return () => registerAuthClearedHandler(null);
  }, [clearLocalSession]);

  // Restore session silently via httpOnly refresh cookie on initial page load
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const refreshed = await silentRefreshSession();
        if (!active) return;
        if (refreshed?.accessToken) {
          const meData = await usersApi.getMe();
          if (!active) return;
          setUser(meData.user);
          setBirthProfile(meData.birthProfile || null);
        }
      } catch {
        if (active) clearLocalSession();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [clearLocalSession]);

  const applyAuthResult = useCallback((result) => {
    if (result?.accessToken) {
      setAccessToken(result.accessToken);
    }
    if (result?.refreshToken) {
      setRefreshToken(result.refreshToken);
    }
    if (result?.user) {
      setUser(result.user);
      if (result.user.language) {
        setLanguage(result.user.language, { syncBackend: false });
      }
    }
    if ('birthProfile' in (result || {})) {
      setBirthProfile(result.birthProfile || null);
    }
    return result;
  }, [setLanguage]);

  const refreshMe = useCallback(async () => {
    const meData = await usersApi.getMe();
    setUser(meData.user);
    setBirthProfile(meData.birthProfile || null);
    return meData;
  }, []);

  const login = useCallback(
    async (body) => {
      const result = await authApi.login(body);
      return applyAuthResult(result);
    },
    [applyAuthResult]
  );

  const adminLogin = useCallback(
    async (body) => {
      const result = await authApi.adminLogin(body);
      return applyAuthResult(result);
    },
    [applyAuthResult]
  );

  const register = useCallback(
    async (body) => {
      const result = await authApi.register(body);
      return applyAuthResult(result);
    },
    [applyAuthResult]
  );

  const verifyOtpLogin = useCallback(
    async (body) => {
      const result = await authApi.verifyOtp(body);
      return applyAuthResult(result);
    },
    [applyAuthResult]
  );

  const logout = useCallback(
    async (allDevices = false) => {
      try {
        const storedRefreshToken = getRefreshToken();
        await authApi.logout({
          allDevices,
          ...(storedRefreshToken ? { refreshToken: storedRefreshToken } : {}),
        });
      } catch {
        // Clear local state even if network fails
      } finally {
        clearLocalSession();
      }
    },
    [clearLocalSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        birthProfile,
        loading,
        isAuthenticated: Boolean(user),
        setUser,
        setBirthProfile,
        refreshMe,
        login,
        adminLogin,
        register,
        verifyOtpLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
