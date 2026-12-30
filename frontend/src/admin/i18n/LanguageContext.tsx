import React, { useState, useEffect, useCallback } from 'react';
import { SUPPORTED_LANGUAGES, type Language } from './types';
import { LanguageContext } from './useLanguage';
import { translations } from './translations';
import { extraTranslations } from './extraTranslations';

const STORAGE_KEY = 'ewms_portal_lang';
const VALID_LANG_CODES = new Set<string>(SUPPORTED_LANGUAGES.map(l => l.code));

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && VALID_LANG_CODES.has(saved)) {
      return saved as Language;
    }
    return 'en';
  });

  const setLanguage = useCallback((lang: Language) => {
    const valid = VALID_LANG_CODES.has(lang) ? lang : 'en';
    setLanguageState(valid);
    localStorage.setItem(STORAGE_KEY, valid);
    document.documentElement.lang = valid;
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const t = (key: string, fallback?: string): string => {
    const extraDict = extraTranslations[language] || extraTranslations.en;
    if (extraDict[key]) {
      return extraDict[key];
    }
    const langDict = translations[language] || translations.en;
    if (langDict[key]) {
      return langDict[key];
    }
    if (extraTranslations.en[key]) {
      return extraTranslations.en[key];
    }
    if (translations.en[key]) {
      return translations.en[key];
    }
    return fallback || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};
