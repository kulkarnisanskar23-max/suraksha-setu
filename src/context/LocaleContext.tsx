import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { DEFAULT_LOCALE, Locale, translations } from './localeData';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
  supportedLocales: Array<{ value: Locale; label: string }>;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    const stored = window.localStorage.getItem('suraksha-locale') as Locale | null;
    if (stored && translations[stored]) {
      setLocaleState(stored);
    } else {
      const nav = (navigator.language || DEFAULT_LOCALE).slice(0, 2) as Locale;
      if (translations[nav]) setLocaleState(nav);
    }
  }, []);

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    window.localStorage.setItem('suraksha-locale', newLocale);
  }, []);

  const t = useCallback(
    (key: string) => {
      return translations[locale]?.[key] ?? translations[DEFAULT_LOCALE][key] ?? key;
    },
    [locale]
  );

  const supportedLocales = useMemo(
    () => [
      { value: 'en' as Locale, label: 'English' },
      { value: 'hi' as Locale, label: 'हिन्दी' },
      { value: 'es' as Locale, label: 'Español' },
      { value: 'fr' as Locale, label: 'Français' },
      { value: 'de' as Locale, label: 'Deutsch' },
      { value: 'mr' as Locale, label: 'मराठी' },
      { value: 'ur' as Locale, label: 'اردو' },
      { value: 'ta' as Locale, label: 'தமிழ्' },
      { value: 'kn' as Locale, label: 'ಕನ್ನಡ' },
      { value: 'te' as Locale, label: 'తెలుగు' },
      { value: 'pa' as Locale, label: 'ਪੰਜਾਬੀ' },
      { value: 'gu' as Locale, label: 'ગુજરાતી' },
      { value: 'bho' as Locale, label: 'भोजपुरी' },
      { value: 'hrn' as Locale, label: 'हरियाणवी' },
    ],
    []
  );

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t, supportedLocales }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used within a LocaleProvider');
  return value;
}
