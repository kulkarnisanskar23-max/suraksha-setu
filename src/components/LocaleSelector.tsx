import * as React from 'react';
import { Locale, useLocale } from '@/context/LocaleContext';

export default function LocaleSelector() {
  const { locale, setLocale, supportedLocales } = useLocale();

  return (
    <select
      value={locale}
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setLocale(e.target.value as Locale)}
      className="text-xs font-mono-cyber bg-secondary border border-border text-foreground rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary"
    >
      {supportedLocales.map((loc) => (
        <option key={loc.value} value={loc.value} className="bg-background text-foreground">
          {loc.label}
        </option>
      ))}
    </select>
  );
}
