import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStrings } from '../strings';
import { getFonts } from '../theme';

const LANGUAGE_KEY = '@hajri_language_v1';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState('en');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_KEY)
      .then((saved) => {
        if (active && (saved === 'en' || saved === 'hi' || saved === 'gu')) {
          setLanguageState(saved);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(async (nextLang) => {
    const valid = nextLang === 'hi' || nextLang === 'gu' ? nextLang : 'en';
    setLanguageState(valid);
    try {
      await AsyncStorage.setItem(LANGUAGE_KEY, valid);
    } catch {
      // Ignore storage write error
    }
  }, []);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t: getStrings(language),
      fonts: getFonts(language),
    }),
    [language, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
