import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStrings } from '../strings';
import { getFonts, getScaledType } from '../theme';

const LANGUAGE_KEY = '@hajri_language_v1';
const TEXT_SIZE_KEY = '@hajri_text_size_v1';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState('en');
  const [textSize, setTextSizeState] = useState('normal');

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(LANGUAGE_KEY),
      AsyncStorage.getItem(TEXT_SIZE_KEY),
    ])
      .then(([savedLang, savedSize]) => {
        if (!active) return;
        if (savedLang === 'en' || savedLang === 'hi' || savedLang === 'gu') {
          setLanguageState(savedLang);
        }
        if (savedSize === 'normal' || savedSize === 'large') {
          setTextSizeState(savedSize);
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

  const setTextSize = useCallback(async (nextSize) => {
    const valid = nextSize === 'large' ? 'large' : 'normal';
    setTextSizeState(valid);
    try {
      await AsyncStorage.setItem(TEXT_SIZE_KEY, valid);
    } catch {
      // Ignore storage write error
    }
  }, []);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      textSize,
      setTextSize,
      t: getStrings(language),
      fonts: getFonts(language),
      type: getScaledType(textSize),
    }),
    [language, setLanguage, textSize, setTextSize]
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
