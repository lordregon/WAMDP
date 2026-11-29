import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";

import { en, fr, type Dictionary, type Language } from "./dictionaries";

interface I18nValue {
  language: Language;
  setLanguage: (language: Language) => void;
  /** The whole dictionary, for lists (suggestions, tab labels…). */
  t: Dictionary;
  /** A dotted path into the dictionary, e.g. `t("chat.emptyTitle")` is typed by hand. */
  translate: (path: string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

const DICTIONARIES: Record<Language, Dictionary> = { fr, en };

/**
 * French-first i18n (#131): both dictionaries are bundled, `fr` is the default and the fallback.
 * There is no device-locale detection yet — the language is chosen in Profile, which is enough while
 * the screens are the deliverable.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("fr");

  const translate = useCallback(
    (path: string): string => {
      const read = (dictionary: Dictionary): unknown =>
        path.split(".").reduce<unknown>((value, key) => {
          if (value && typeof value === "object" && key in (value as Record<string, unknown>)) {
            return (value as Record<string, unknown>)[key];
          }
          return undefined;
        }, dictionary);

      const value = read(DICTIONARIES[language]) ?? read(fr);
      return typeof value === "string" ? value : path;
    },
    [language]
  );

  const value = useMemo<I18nValue>(
    () => ({ language, setLanguage, t: DICTIONARIES[language], translate }),
    [language, translate]
  );

  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n(): I18nValue {
  const value = use(I18nContext);
  if (!value) {
    throw new Error("useI18n must be used inside <I18nProvider>");
  }
  return value;
}
