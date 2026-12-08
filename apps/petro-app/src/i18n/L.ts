/** ترجمة بالنص العربي مفتاحاً. اللغة تُقرأ مرة عند الإقلاع؛ تبديلها يعيد تحميل التطبيق. */
import { ar, enUS } from 'date-fns/locale';
import en from './auto-en.json';

const read = (): string => {
  try { return localStorage.getItem('petro_lang') || 'ar'; } catch { return 'ar'; }
};
export const isEN = read().startsWith('en');
export const DIR: 'rtl' | 'ltr' = isEN ? 'ltr' : 'rtl';
export const LOCALE = isEN ? 'en-GB' : 'ar-SA';
export const dfLocale = isEN ? enUS : ar;
const dict = en as Record<string, string>;

export function L(key: string, ...args: unknown[]): string {
  const s = isEN ? dict[key] ?? key : key;
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < args.length ? String(args[Number(i)]) : m)) : s;
}
