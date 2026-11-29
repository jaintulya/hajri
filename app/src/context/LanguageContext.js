import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getStrings } from '../strings';
import { getFonts } from '../theme';
import { getSecureItem, setSecureItem } from '../utils/storage';

const LANGUAGE_KEY = 'hajri_language';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState('en');

  useEffect(() => {
    let active = true;
    getSecureItem(LANGUAGE_KEY).then((saved) => {
      if (active && (saved === 'en' || saved === 'hi' || saved === 'gu')) {
        setLanguageState(saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(async (nextLang) => {
    const valid = nextLang === 'hi' || nextLang === 'gu' ? nextLang : 'en';
    setLanguageState(valid);
    await setSecureItem(LANGUAGE_KEY, valid);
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
