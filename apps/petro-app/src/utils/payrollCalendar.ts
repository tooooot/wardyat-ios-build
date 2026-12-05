/** مواعيد الرواتب التي تعلنها الشركة — منطق نقي */
import { addDays, addMonths, differenceInCalendarDays, format } from 'date-fns';
import { Period, clampCutoff, getPeriodFor } from './payPeriod';

export interface PayrollEntry {
  /** يوم قفل الراتب yyyy-MM-dd */
  periodEnd: string;
  /** التاريخ الأول في جدول الشركة (قفل الراتب المعتمد من نوفمبر 2026) */
  firstCutoff?: string | null;
  stubDate: string | null;
  salaryDate: string | null;
  note?: string | null;
}

export type CutoffSource = 'first' | 'regular' | 'month' | 'day';

/** أول شهر يُعتمد فيه التاريخ الأول؛ ما قبله يبقى على القديم */
export const FIRST_CUTOFF_FROM = '2026-11';

/**
 * المواعيد حسب اختيار المستخدم، ومعها «يوم الاحتياط» الذي تُمرَّر به لدوال الفترة.
 * first: التاريخ الأول من نوفمبر 2026 · regular: العمود القديم · month: آخر الشهر · day: يوم يحدده المستخدم
 */
export function applyCutoffSource(entries: PayrollEntry[], source: CutoffSource, customDay: number): { entries: PayrollEntry[]; day: number } {
  if (source === 'month') return { entries, day: 0 };
  if (source === 'day') return { entries, day: customDay };
  if (source === 'regular') return { entries, day: 21 };
  return {
    entries: entries.map((e) => (e.firstCutoff && e.periodEnd.slice(0, 7) >= FIRST_CUTOFF_FROM ? { ...e, periodEnd: e.firstCutoff } : e)),
    day: 7,
  };
}

const key = (d: Date) => format(d, 'yyyy-MM-dd');
const parse = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const sorted = (e: PayrollEntry[]) => [...e].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));

/**
 * الفترة الحالية: تنتهي بأقرب قفل راتب معلن لم يمضِ (≥ اليوم)، وتبدأ بعد قفل الراتب المعلن السابق.
 * بلا إعلان تعود لتقدير المستخدم (cutoffDay).
 */
export function getPeriodFromCalendar(today: Date, entries: PayrollEntry[], fallbackCutoffDay: number): Period & { announced: boolean } {
  // وضع الشهر الكامل (الافتراضي): كعوب الشركة تنتهي آخر الشهر وتُدفع مسبقاً حسب الجدول؛ فنهاية الفترة آخر الشهر،
  // و«قفل الراتب» المعلن (نحو 21) لا يحدد الساعات بل يبقى مرجعاً للشركة فقط. التواريخ المفيدة هنا: الإيداع والكعب.
  if (clampCutoff(fallbackCutoffDay) === 0) {
    const per = getPeriodFor(today, 0);
    return { ...per, announced: entries.some((e) => (e.salaryDate ?? '').slice(0, 7) === per.to.slice(0, 7)) };
  }
  const t = key(today);
  const list = sorted(entries);
  const next = list.find((e) => e.periodEnd >= t);
  if (!next) {
    if (list.length === 0) return { ...getPeriodFor(today, fallbackCutoffDay), announced: false };
    // كل المعلن مضى: قدّر شهراً بعد آخر قفل الراتب معلن، وابدأ من اليوم التالي له
    let prevEnd = parse(list[list.length - 1].periodEnd);
    let end = addMonths(prevEnd, 1);
    while (key(end) < t) {
      prevEnd = end;
      end = addMonths(prevEnd, 1);
    }
    return { from: key(addDays(prevEnd, 1)), to: key(end), announced: false };
  }
  const prev = [...list].reverse().find((e) => e.periodEnd < next.periodEnd);
  const end = parse(next.periodEnd);
  const prevEnd = prev
    ? parse(prev.periodEnd)
    : new Date(end.getFullYear(), end.getMonth() - 1, clampCutoff(fallbackCutoffDay));
  return { from: key(addDays(prevEnd, 1)), to: next.periodEnd, announced: true };
}

/**
 * الفترة المنتهية التي لم يُصرف راتبها بعد (تهم الموظف يوم الكعب): آخر قفل الراتب قبل اليوم
 * ما دام الراتب (أو الكعب، أو 45 يوماً كحدّ أقصى عند غياب التواريخ) لم يمضِ.
 */
export function getPendingPeriod(today: Date, entries: PayrollEntry[], fallbackCutoffDay: number): (Period & { entry: PayrollEntry }) | null {
  // في وضع الشهر الكامل يُدفع الراتب قبل نهاية الشهر، فلا فترة «منتهية لم يُصرف راتبها»
  if (clampCutoff(fallbackCutoffDay) === 0) return null;
  const t = key(today);
  const list = sorted(entries);
  const last = [...list].reverse().find((e) => e.periodEnd < t);
  if (!last) return null;
  const settled = last.salaryDate ?? last.stubDate ?? key(addDays(parse(last.periodEnd), 45));
  if (settled < t) return null;
  const prev = [...list].reverse().find((e) => e.periodEnd < last.periodEnd);
  const end = parse(last.periodEnd);
  const prevEnd = prev ? parse(prev.periodEnd) : new Date(end.getFullYear(), end.getMonth() - 1, clampCutoff(fallbackCutoffDay));
  return { from: key(addDays(prevEnd, 1)), to: last.periodEnd, entry: last };
}

export interface Upcoming {
  date: string;
  daysLeft: number;
}

const upcoming = (today: Date, dates: (string | null)[]): Upcoming | null => {
  const t = key(today);
  const d = dates.filter((x): x is string => !!x && x >= t).sort()[0];
  return d ? { date: d, daysLeft: differenceInCalendarDays(parse(d), today) } : null;
};

export function nextDates(today: Date, entries: PayrollEntry[]) {
  return {
    cutoff: upcoming(today, entries.map((e) => e.periodEnd)),
    stub: upcoming(today, entries.map((e) => e.stubDate)),
    salary: upcoming(today, entries.map((e) => e.salaryDate)),
  };
}

/** موعد الكعب غير مكتوب في جدول الشركة: يُشتق من الراتب ناقص عدد أيام تحدده الإدارة (0 = بلا اشتقاق) */
export function withDerivedStub(entries: PayrollEntry[], daysBefore: number): PayrollEntry[] {
  if (!(daysBefore > 0)) return entries;
  return entries.map((e) => (e.stubDate || !e.salaryDate ? e : { ...e, stubDate: key(addDays(parse(e.salaryDate), -Math.round(daysBefore))) }));
}

export const isStubDay = (today: Date, entries: PayrollEntry[]) => entries.some((e) => e.stubDate === key(today));

