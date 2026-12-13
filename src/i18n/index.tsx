import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import en from "./locales/en.json";
import zhCN from "./locales/zh-CN.json";

/**
 * Community contributors: to add a new language, drop a JSON file in `./locales/`,
 * import it above, and register it in `LOCALES` below.
 */
export const LOCALES = {
  "zh-CN": { label: "中文", short: "中", messages: zhCN },
  en: { label: "English", short: "EN", messages: en },
} as const;

export type LocaleCode = keyof typeof LOCALES;

const LS_LOCALE = "xingliu_locale";

function detectInitialLocale(): LocaleCode {
  const saved = localStorage.getItem(LS_LOCALE);
  if (saved && saved in LOCALES) return saved as LocaleCode;
  const nav = (navigator.language || "en").toLowerCase();
  if (nav.startsWith("zh")) return "zh-CN";
  return "en";
}

function getNested(obj: Record<string, unknown>, path: string): string | undefined {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (cur && typeof cur === "object" && part in cur) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === "string" ? cur : undefined;
}

interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (code: LocaleCode) => void;
  cycleLocale: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(detectInitialLocale);

  const setLocale = (code: LocaleCode) => {
    setLocaleState(code);
    localStorage.setItem(LS_LOCALE, code);
  };

  const cycleLocale = () => {
    const keys = Object.keys(LOCALES) as LocaleCode[];
    const next = keys[(keys.indexOf(locale) + 1) % keys.length];
    setLocale(next);
  };

  const t = (key: string, params?: Record<string, string | number>): string => {
    const template =
      getNested(LOCALES[locale].messages as unknown as Record<string, unknown>, key) ??
      getNested(LOCALES.en.messages as unknown as Record<string, unknown>, key) ??
      key;

    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (_, k: string) =>
      params[k] !== undefined ? String(params[k]) : `{${k}}`
    );
  };

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t("app.title");
  }, [locale]);

  return (
    <I18nContext.Provider value={{ locale, setLocale, cycleLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
