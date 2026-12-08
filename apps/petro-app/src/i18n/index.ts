/**
 * i18n setup for petro app — Arabic (default) + English.
 * Detects saved language from localStorage; falls back to navigator.language.
 *
 * Direction (RTL/LTR) is wired separately in <App> via document.documentElement.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import ar from './locales/ar.json';
import en from './locales/en.json';

export const SUPPORTED_LANGS = ['ar', 'en'] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      ar: { translation: ar },
      en: { translation: en },
    },
    fallbackLng: 'ar',
    supportedLngs: SUPPORTED_LANGS,
    detection: {
      order: ['localStorage'], // الافتراضي عربي، والإنجليزية باختيار المستخدم
      caches: ['localStorage'],
      lookupLocalStorage: 'petro_lang',
    },
    interpolation: { escapeValue: false },
  });

export function setLanguage(lang: Lang) {
  i18n.changeLanguage(lang);
  try { localStorage.setItem('petro_lang', lang); } catch {}
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  // النصوص الثابتة تُقرأ عند الإقلاع، فإعادة التحميل تطبّق اللغة على كل الشاشات
  window.location.reload();
}

export default i18n;
