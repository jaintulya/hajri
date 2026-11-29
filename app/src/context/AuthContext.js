import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { clearAllLocalData } from '../local/localDb';

const AuthContext = createContext(null);

const GUEST_USER = {
  id: 'guest',
  name: 'Guest',
  mobile: null,
  email: null,
  authProvider: 'guest',
};

export function AuthProvider({ children }) {
  const clearAllData = useCallback(async () => {
    await clearAllLocalData();
  }, []);

  const value = useMemo(
    () => ({
      status: 'authenticated',
      token: 'guest-local',
      user: GUEST_USER,
      bootError: null,
      isSlowConnection: false,
      isGuest: true,
      clearAllData,
    }),
    [clearAllData]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
