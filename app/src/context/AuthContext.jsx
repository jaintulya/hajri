import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  apiFetch,
  setApiAuthToken,
  setUnauthorizedHandler,
} from '../api/client';
import { useLanguage } from './LanguageContext';
import {
  getFreshFirebaseIdToken,
  signOutNativeFirebaseGoogle,
  subscribeFirebaseAuthState,
  waitForRestoredFirebaseUser,
} from '../utils/firebaseAuth';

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
  const firebaseAuthInFlightRef = useRef(false);
  const sawFirebaseUserRef = useRef(false);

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
    firebaseAuthInFlightRef.current = false;
    sawFirebaseUserRef.current = false;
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
    await signOutNativeFirebaseGoogle();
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
      let savedToken = await loadStoredToken();
      if (savedToken) {
        setApiAuthToken(savedToken);
        setToken(savedToken);
        try {
          const res = await apiFetch('/api/auth/me', {
            language: languageRef.current,
            token: savedToken,
            onSlowChange: setBootSlow,
            skipAuthReset: true,
          });

          if (res && res.user) {
            setUser(res.user);
            return;
          }
          savedToken = null;
        } catch (err) {
          if (err && err.status === 401) {
            savedToken = null;
          } else {
            throw err;
          }
        }
      }

      // If no valid backend JWT exists yet (or it expired), restore persisted Firebase Google Auth session
      const firebaseUser = await waitForRestoredFirebaseUser();
      if (firebaseUser) {
        sawFirebaseUserRef.current = true;
        const firebaseIdToken = await getFreshFirebaseIdToken(firebaseUser);
        if (firebaseIdToken) {
          const res = await apiFetch('/api/auth/google', {
            method: 'POST',
            body: { firebaseIdToken },
            language: languageRef.current,
            onSlowChange: setBootSlow,
            skipAuthReset: true,
          });
          if (res && res.token && res.user) {
            await persistSession(res.token, res.user);
            return;
          }
        }
      }

      await logout();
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
  }, [logout, persistSession]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    return subscribeFirebaseAuthState((fbUser) => {
      if (fbUser) {
        sawFirebaseUserRef.current = true;
        return;
      }
      if (sawFirebaseUserRef.current && !firebaseAuthInFlightRef.current) {
        logout();
      }
    });
  }, [logout]);

  const login = useCallback(
    async ({ username, pin, onSlowChange }) => {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { username, pin },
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
    async ({ name, username, pin, confirmPin, onSlowChange }) => {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: { name, username, pin, confirmPin },
        language: languageRef.current,
        onSlowChange,
        skipAuthReset: true,
      });
      await persistSession(res.token, res.user);
      return res.user;
    },
    [persistSession]
  );

  const changePin = useCallback(
    async ({ currentPin, newPin, confirmNewPin, onSlowChange }) => {
      const res = await apiFetch('/api/auth/change-pin', {
        method: 'POST',
        body: { currentPin, newPin, confirmNewPin },
        language: languageRef.current,
        onSlowChange,
        skipAuthReset: true,
      });
      if (res && res.user) {
        setUser(res.user);
      }
      return res;
    },
    []
  );

  const loginWithGoogle = useCallback(
    async ({ idToken, accessToken, firebaseIdToken, onSlowChange }) => {
      firebaseAuthInFlightRef.current = true;
      try {
        const res = await apiFetch('/api/auth/google', {
          method: 'POST',
          body: { idToken, accessToken, firebaseIdToken },
          language: languageRef.current,
          onSlowChange,
          skipAuthReset: true,
        });
        if (firebaseIdToken) {
          sawFirebaseUserRef.current = true;
        }
        await persistSession(res.token, res.user);
        return res.user;
      } finally {
        firebaseAuthInFlightRef.current = false;
      }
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
      changePin,
      loginWithGoogle,
      logout,
      retrySession: bootstrap,
    }),
    [token, user, bootstrapping, bootSlow, bootError, login, register, changePin, loginWithGoogle, logout, bootstrap]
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
