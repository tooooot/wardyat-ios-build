import { L } from '@/i18n/L';
/** الدفعات السنوية (بدل إجازة، راتب 13، مكافآت) — منطق نقي، محلي على الجهاز */
import { addDays, addYears, differenceInCalendarDays, format } from 'date-fns';
import { toHijri } from './hijriConverter';

export type AnnualKind = 'basic_multiple' | 'fixed';

export interface AnnualPayment {
  id: string;
  name: string;
  /** مضاعف البيسك (0.6 = 60%) أو مبلغ ثابت */
  kind: AnnualKind;
  value: number;
  /** الموعد المتوقع yyyy-MM-dd، أو null إن لم يُعرف */
  date: string | null;
  /** إن وُجدت القاعدة فهي تغلب `date`: بعد بداية رمضان بـ ruleDays يوماً */
  rule?: 'ramadan_plus';
  ruleDays?: number;
  /** تتكرر كل سنة */
  yearly: boolean;
}

/** قوالب جاهزة تُضاف بضغطة، والمستخدم يعدّل أي رقم فيها */
export const ANNUAL_PRESETS: { key: string; make: () => Omit<AnnualPayment, 'id'> }[] = [
  { key: L("راتب 13 (رمضان)"), make: () => ({ name: L("راتب 13 (رمضان)"), kind: 'basic_multiple', value: 1, date: null, rule: 'ramadan_plus', ruleDays: 13, yearly: true }) },
  { key: L("بدل الإجازة السنوي"), make: () => ({ name: L("بدل الإجازة السنوي"), kind: 'basic_multiple', value: 0.6, date: null, yearly: true }) },
  { key: L("مكافأة الخدمة"), make: () => ({ name: L("مكافأة الخدمة"), kind: 'fixed', value: 0, date: null, yearly: false }) },
  { key: L("مكافأة الأداء"), make: () => ({ name: L("مكافأة الأداء"), kind: 'fixed', value: 0, date: null, yearly: true }) },
];

const key = (d: Date) => format(d, 'yyyy-MM-dd');
const parse = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** أول يوم رمضان في السنة الميلادية (تقدير من التقويم الهجري المضمّن) */
export function ramadanStart(year: number): Date | null {
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = addDays(d, 1)) {
    const h = toHijri(d);
    if (h.month === 9 && h.day === 1) return d;
  }
  return null;
}

export function annualAmount(p: AnnualPayment, basic: number | null): number | null {
  if (!Number.isFinite(p.value) || p.value <= 0) return null;
  if (p.kind === 'fixed') return Math.round(p.value * 100) / 100;
  return basic && basic > 0 ? Math.round(basic * p.value * 100) / 100 : null;
}

/** أقرب موعد لهذه الدفعة من `today` (يشمل اليوم)، أو null إن لم يُحدَّد/انتهى */
export function nextAnnualDate(p: AnnualPayment, today: Date): Date | null {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (p.rule === 'ramadan_plus') {
    for (let y = t0.getFullYear(); y <= t0.getFullYear() + 2; y++) {
      const rs = ramadanStart(y);
      if (!rs) continue;
      const d = addDays(rs, p.ruleDays ?? 13);
      if (d >= t0) return p.yearly || y === t0.getFullYear() ? d : null;
    }
    return null;
  }
  if (!p.date) return null;
  let d = parse(p.date);
  if (d >= t0) return d;
  if (!p.yearly) return null;
  while (d < t0) d = addYears(d, 1);
  return d;
}

export interface AnnualUpcoming {
  id: string;
  name: string;
  date: string | null;
  daysLeft: number | null;
  amount: number | null;
}

/** الدفعات القادمة: ذات الموعد أولاً مرتبة بالأقرب، ثم غير المحددة */
export function upcomingAnnual(today: Date, list: AnnualPayment[] | undefined, basic: number | null): AnnualUpcoming[] {
  const out: AnnualUpcoming[] = (list ?? []).map((p) => {
    const d = nextAnnualDate(p, today);
    return {
      id: p.id,
      name: p.name,
      date: d ? key(d) : null,
      daysLeft: d ? differenceInCalendarDays(d, today) : null,
      amount: annualAmount(p, basic),
    };
  });
  return out.sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9));
}
