/** قسط قرض الإسكان (HOP) ورصيده: دالة نقية. الرصيد من كعب الراتب («HOP Balance as of …») يدخله المستخدم */
import { addMonths, differenceInCalendarMonths, format } from 'date-fns';

export interface HomeLoanBalance {
  /** الرصيد المتبقي كما في الكعب */
  amount: number;
  /** تاريخ «as of» في الكعب (yyyy-MM-dd): الأقساط بعده لم تدخل في الرصيد */
  asOf: string;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const parse = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

/** القسط المخصوم عن فترة تنتهي في `periodTo`: المعتاد مقيداً بما بقي. بلا رصيد مدخل ⟵ المعتاد */
export function loanInstallmentFor(usual: number, bal: HomeLoanBalance | null | undefined, periodTo: string): number {
  if (!bal || !(bal.amount >= 0) || !bal.asOf || usual <= 0) return usual;
  const k = differenceInCalendarMonths(parse(periodTo), parse(bal.asOf)) - 1; // أقساط شهور بعد as-of وقبل هذه الفترة
  if (k < 0) return usual; // فترة قبل تاريخ الرصيد: لا نعرف
  const remaining = bal.amount - k * usual;
  return r2(Math.max(0, Math.min(usual, remaining)));
}

/** آخر شهر يُخصم فيه القسط (yyyy-MM) وعدد الأقساط المتبقية بدءاً من الفترة التي تلي as-of */
export function loanPayoff(usual: number, bal: HomeLoanBalance | null | undefined): { lastMonth: string; count: number; lastAmount: number } | null {
  if (!bal || usual <= 0 || !(bal.amount > 0) || !bal.asOf) return null;
  const count = Math.ceil(bal.amount / usual - 1e-9);
  const lastAmount = r2(bal.amount - (count - 1) * usual);
  return { lastMonth: format(addMonths(parse(bal.asOf), count), 'yyyy-MM'), count, lastAmount };
}
