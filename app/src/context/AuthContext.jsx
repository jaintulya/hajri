import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  apiFetch,
  setApiAuthToken,
  setUnauthorizedHandler,
} from '../api/client';
import { useLanguage } from './LanguageContext';
import { signOutNativeGoogle } from '../utils/nativeGoogleSignOut';

const TOKEN_STORAGE_KEY = 'hajri_auth_token_v1';

async function loadStoredToken() {
  if (Platform.OS === 'web') {
    try {
      return typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(TOKEN_STORAGE_KEY)
        : null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
}

async function saveStoredToken(nextToken) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    }
    return;
  }
  await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, nextToken);
}

async function clearStoredToken() {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { language } = useLanguage();
  const languageRef = useRef(language);
  languageRef.current = language;

  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [bootSlow, setBootSlow] = useState(false);
  const [bootError, setBootError] = useState('');

  const persistSession = useCallback(async (nextToken, nextUser) => {
    setApiAuthToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setBootError('');
    try {
      await saveStoredToken(nextToken);
    } catch {
      // Non-fatal if browser/device storage temporarily fails; session stays active in memory.
    }
  }, []);

  const logout = useCallback(async () => {
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    setBootError('');
    setBootSlow(false);
    try {
      await clearStoredToken();
    } catch {
      // Ignore storage delete error
    }
    await signOutNativeGoogle();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const bootstrap = useCallback(async () => {
    setBootstrapping(true);
    setBootError('');
    setBootSlow(false);

    try {
      const savedToken = await loadStoredToken();
      if (!savedToken) {
        setApiAuthToken(null);
        setToken(null);
        setUser(null);
        return;
      }

      setApiAuthToken(savedToken);
      setToken(savedToken);

      const res = await apiFetch('/api/auth/me', {
        language: languageRef.current,
        token: savedToken,
        onSlowChange: setBootSlow,
        skipAuthReset: true,
      });

      if (res && res.user) {
        setUser(res.user);
      } else {
        await logout();
      }
    } catch (err) {
      if (err && err.status === 401) {
        await logout();
      } else {
        setBootError(err && err.message ? err.message : 'Unable to connect to server.');
      }
    } finally {
      setBootstrapping(false);
      setBootSlow(false);
    }
  }, [logout]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = useCallback(
    async ({ mobile, pin, onSlowChange }) => {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { mobile, pin },
        language: languageRef.current,
        onSlowChange,
        skipAuthReset: true,
      });
      await persistSession(res.token, res.user);
      return res.user;
    },
    [persistSession]
  );

  const register = useCallback(
    async ({ name, mobile, pin, onSlowChange }) => {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: { name, mobile, pin },
        language: languageRef.current,
        onSlowChange,
        skipAuthReset: true,
      });
      await persistSession(res.token, res.user);
      return res.user;
    },
    [persistSession]
  );

  const loginWithGoogle = useCallback(
    async ({ idToken, accessToken, onSlowChange }) => {
      const res = await apiFetch('/api/auth/google', {
        method: 'POST',
        body: { idToken, accessToken },
        language: languageRef.current,
        onSlowChange,
        skipAuthReset: true,
      });
      await persistSession(res.token, res.user);
      return res.user;
    },
    [persistSession]
  );

  const value = useMemo(
    () => ({
      token,
      user,
      bootstrapping,
      bootSlow,
      bootError,
      login,
      register,
      loginWithGoogle,
      logout,
      retrySession: bootstrap,
    }),
    [token, user, bootstrapping, bootSlow, bootError, login, register, loginWithGoogle, logout, bootstrap]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
