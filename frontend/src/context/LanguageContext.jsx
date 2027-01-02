import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import en from '../locales/en';
import hi from '../locales/hi';
import sa from '../locales/sa';
import { bn, gu, kn, ml, mr, or, ta, te, ur } from '../locales/indian';
import { getAccessToken } from '../api/client';
import * as usersApi from '../api/users';

const STORAGE_KEY = 'na_language';
const BACKEND_SUPPORTED = new Set(['en', 'hi', 'sa', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml']);

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'EN', native: 'English', name: 'English' },
  { code: 'hi', label: 'हिन्दी', native: 'हिन्दी', name: 'Hindi' },
  { code: 'bn', label: 'বাংলা', native: 'বাংলা', name: 'Bengali' },
  { code: 'mr', label: 'मराठी', native: 'मराठी', name: 'Marathi' },
  { code: 'te', label: 'తెలుగు', native: 'తెలుగు', name: 'Telugu' },
  { code: 'ta', label: 'தமிழ்', native: 'தமிழ்', name: 'Tamil' },
  { code: 'gu', label: 'ગુજરાતી', native: 'ગુજરાતી', name: 'Gujarati' },
  { code: 'ur', label: 'اردو', native: 'اردو', name: 'Urdu', rtl: true },
  { code: 'kn', label: 'ಕನ್ನಡ', native: 'ಕನ್ನಡ', name: 'Kannada' },
  { code: 'or', label: 'ଓଡ଼ିଆ', native: 'ଓଡ଼ିଆ', name: 'Odia' },
  { code: 'ml', label: 'മലയാളം', native: 'മലയാളം', name: 'Malayalam' },
  { code: 'sa', label: 'संस्कृतम्', native: 'संस्कृतम्', name: 'Sanskrit' },
];

const VALID_LANGS = LANGUAGE_OPTIONS.map((l) => l.code);
const TRANSLATIONS = { en, hi, sa, bn, mr, te, ta, gu, ur, kn, or, ml };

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
    if (syncBackend && BACKEND_SUPPORTED.has(lang) && getAccessToken()) {
      usersApi.updateMe({ language: lang }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    const opt = LANGUAGE_OPTIONS.find((l) => l.code === language);
    document.documentElement.dir = opt?.rtl ? 'rtl' : 'ltr';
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
