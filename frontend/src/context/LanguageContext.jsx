import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import en from '../locales/en';
import hi from '../locales/hi';
import sa from '../locales/sa';
import { getAccessToken } from '../api/client';
import * as usersApi from '../api/users';

const STORAGE_KEY = 'na_language';
const VALID_LANGS = ['en', 'hi', 'sa'];

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'hi', label: 'हिन्दी', name: 'हिन्दी (Hindi)' },
  { code: 'sa', label: 'संस्कृतम्', name: 'संस्कृतम् (Sanskrit)' },
];

const TRANSLATIONS = { en, hi, sa };

const LanguageContext = createContext(null);

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return ctx;
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return VALID_LANGS.includes(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = useCallback((lang, { syncBackend = true } = {}) => {
    if (!VALID_LANGS.includes(lang)) return;
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    if (syncBackend && getAccessToken()) {
      usersApi.updateMe({ language: lang }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const t = useCallback(
    (key, fallback) => TRANSLATIONS[language]?.[key] ?? TRANSLATIONS.en[key] ?? fallback ?? key,
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, options: LANGUAGE_OPTIONS }}>
      {children}
    </LanguageContext.Provider>
  );
}
