import { L } from '@/i18n/L';
/** فترة الراتب (قفل الراتب) وكشف الساعات — منطق نقي، بلا واجهة */
import { addDays, format } from 'date-fns';
import { WorkLogMap, dateKey } from './workLogs';
import { toHijri } from './hijriConverter';
import type { AnnualPayment } from './annualPayments';
import { loanInstallmentFor, type HomeLoanBalance } from './homeLoan';

export type HoursSystem = 8 | 12;

/** نظام 12 ساعة موقوف مؤقتاً (حساباته غير مؤكدة)؛ يعود بتغيير هذا الثابت بعد اعتماد جدوله الرسمي */
export const HOURS_12_AVAILABLE = false;

/** رموز الغياب/الإجازة (كما تُسجَّل في الشركة). المخصومة لا يُدفع أجر دوامها، وكلها تقطع مكافأة اليوم السابع */
export type LeaveCode = 'L' | 'P' | 'M' | 'X' | 'Z';
export const LEAVE_TYPES: { code: LeaveCode; label: string; paid: boolean }[] = [
  { code: 'L', label: L("إجازة مدفوعة"), paid: true },
  { code: 'P', label: L("زواج / مولود / عزاء وغيرها (مدفوعة)"), paid: true },
  { code: 'M', label: L("سيك ليف (مدفوع)"), paid: true },
  { code: 'X', label: L("غياب بعذر (مخصوم)"), paid: false },
  { code: 'Z', label: L("غياب بدون عذر (مخصوم)"), paid: false },
];
export const isPaidLeave = (c: LeaveCode) => LEAVE_TYPES.find((x) => x.code === c)?.paid !== false;
export const leaveTitle = (c: LeaveCode) => `${c} Time — ${LEAVE_TYPES.find((x) => x.code === c)!.label}`;
/** الرمز من عنوان حدث التقويم؛ أي إجازة شخصية بلا رمز تُعدّ L مدفوعة */
export function leaveCodeFromTitle(title: string): LeaveCode {
  const m = /^([LPMXZ]) Time/.exec(title.trim());
  return (m ? m[1] : 'L') as LeaveCode;
}
export type LeaveMap = Record<string, LeaveCode>;

export interface DayType {
  id: string;
  name: string;
  multiplier: number;
}

export interface PaySettings {
  hoursSystem: HoursSystem;
  /** آخر يوم في الفترة (شامل). 0 = آخر يوم في الشهر (الافتراضي: كعوب الشركة تنتهي آخر الشهر)؛ وإلا من اليوم التالي له في الشهر السابق حتى هذا اليوم */
  cutoffDay: number;
  /** مصدر قفل الراتب: التاريخ الأول (الافتراضي)، القديم، آخر الشهر، أو يوم يحدده المستخدم */
  cutoffSource: 'first' | 'regular' | 'month' | 'day';
  /** رقم نسخة تعريف الفترة: لترحيل من بقي على 15 الافتراضي القديم إلى نهاية الشهر مرة واحدة */
  cutoffV?: number;
  /** شكل عرض الكشف: تطبيق (الافتراضي) أو مطابق لكعب الشركة */
  stubStyle?: 'app' | 'company';
  /** رصيد الإجازة كما في آخر كعب (إدخال يدوي أو من رفع كعب) — لا يحسبه التطبيق */
  vacationBalance?: number | null;
  /** قيمة الساعة يدخلها المستخدم (اختياري) */
  hourlyRate: number | null;
  /** أنواع أيام إضافية بمعاملها (عطل…) — تُدار من المستخدم */
  dayTypes: DayType[];
  /** أيام العطل التي يدخلها المستخدم (عيد/وطني/تأسيس/إجازة طويلة) — العمل الإضافي فيها بمعامل العطلة تلقائياً */
  holidays: { date: string; name: string }[];
  /** يوم نزول كعب الراتب والراتب من الشهر (إدخال المستخدم، يُستعمل حين لا تعلن الشركة) */
  stubDay: number | null;
  salaryDay: number | null;
  /** بدلات وخصومات ثابتة للفترة (إدخال المستخدم) للصافي التقديري */
  allowances: number | null;
  deductions: number | null;
  /** صافي كعب الراتب الفعلي الذي أدخله المستخدم للمقارنة، بمفتاح آخر يوم في الفترة */
  stubChecks: Record<string, number>;
  /** مكافأة اليوم السابع التلقائية (تُلغى إن انقطع أحد أيام الشفت السبعة بإجازة مسجّلة) */
  seventhDayBonus: boolean;
  /** الراتب الأساسي (إدخال المستخدم) والدرجة الوظيفية */
  basicSalary: number | null;
  grade: number | null;
  /** ساكن في سكن الشركة ← يُلغى بدل السكن */
  livesInHousing: boolean;
  /** عليه قرض الإسكان ← خصم مستقل (نسبة من البيسك تضعها الإدارة) */
  homeLoan: boolean;
  /** رصيد قرض الإسكان من الكعب (اختياري): به يتوقف الخصم تلقائياً عند السداد */
  homeLoanBalance?: HomeLoanBalance | null;
  /** ادخار شهري يدخله المستخدم بنفسه */
  savings: number | null;
  /** طريقة توزيع البدلات على أيام الفترة (للمكتسب حتى اليوم والإجازات) */
  allowanceMethod: AllowanceMethod;
  /** أساس ساند والتأمينات */
  deductionBase: DeductionBase;
  /** أساس سعر ساعة العمل الإضافي واليوم السابع: البيسك فقط، أو البيسك مع البدلات (يرفع العمل الإضافي) */
  overtimeBase: 'basic' | 'basic_allow';
  /** مشتق وقت العرض (لا يُحفظ): سعر ساعة العمل الإضافي حين يشمل البدلات */
  overtimeRate?: number | null;
  /** يعمل في الأمن (سيكيوريتي) ← يُضاف بدل الخطر */
  security: boolean;
  /** اختيار المستخدم لبدلاته (من لا يستحق بدلاً يطفئه، مثل من عنده سيارة من الشركة) */
  allowShift: boolean;
  allowTransport: boolean;
  allowHousing: boolean;
  /** اختيار المستخدم لخصوماته */
  deductSaned: boolean;
  deductGosi: boolean;
  /** نسب يعدّلها المستخدم لنفسه (تغلب قواعد التطبيق): المفتاح اسم النسبة في PayRules */
  rateOverrides: Partial<Record<OverridableRate, number>>;
  /** كم شهراً نحتفظ بكشوف الفترات المنتهية على الجوال (الأقدم يُحذف تلقائياً) */
  archiveMonths: number;
  /** أنهى المستخدم أسئلة البداية (أو تخطّاها) */
  setupDone: boolean;
  /** دفعات سنوية (بدل إجازة، راتب 13، مكافآت) تظهر في العدّاد */
  annualPayments: AnnualPayment[];
}

export type OverridableRate = 'transportPct' | 'housingPct' | 'hazardPct' | 'sanedPct' | 'gosiPct' | 'homeLoanPct';
export type AllowanceMethod = 'period' | 'workdays' | 'hours';
export type DeductionBase = 'basic' | 'basic_allow' | 'basic_allow_ot';

export const DEFAULT_PAY_SETTINGS: PaySettings = {
  hoursSystem: 8,
  cutoffDay: 0,
  cutoffSource: 'first',
  cutoffV: 2,
  hourlyRate: null,
  // العطل (عيد/يوم وطني/تأسيس/إجازة طويلة): الساعة بساعتين — أكّده المستخدم 2026-10-11
  dayTypes: [{ id: 'holiday', name: L("عطلة رسمية"), multiplier: 2 }],
  holidays: [],
  stubDay: null,
  salaryDay: null,
  allowances: null,
  deductions: null,
  stubChecks: {},
  seventhDayBonus: true,
  basicSalary: null,
  grade: null,
  livesInHousing: false,
  homeLoan: false,
  savings: null,
  allowanceMethod: 'period',
  deductionBase: 'basic',
  overtimeBase: 'basic',
  security: false,
  allowShift: true,
  allowTransport: true,
  allowHousing: true,
  deductSaned: true,
  deductGosi: true,
  rateOverrides: {},
  archiveMonths: 12,
  setupDone: false,
  annualPayments: [],
};

/** معامل العمل الإضافي العادي: 12 ساعة = الساعة بساعتها، 8 ساعات = ساعة ونصف */
export const baseMultiplier = (system: HoursSystem) => (system === 12 ? 1 : 1.5);

/** العمل الإضافي في يوم راحة: ساعة ونصف (أكّده المستخدم 2026-10-11) */
export const OFF_DAY_MULTIPLIER = 1.5;
/** نظام 12 ساعة: الساعة بساعتها إلا في رمضان فبساعة ونصف */
export const RAMADAN_MULTIPLIER = 1.5;

export const isRamadan = (d: Date) => toHijri(d).month === 9;

export function clampCutoff(day: number): number {
  if (!Number.isFinite(day)) return 0;
  if (day === 0) return 0;
  return Math.min(28, Math.max(1, Math.round(day)));
}

/** قواعد الإدارة (ثابتة لكل المستخدمين، يعدّلها المدير): البدلات والخصومات وقاسم الساعة */
export interface PayRules {
  /** بدل الشيفت: درجات من minGrade حتى highGrade-1 ← low، ومن highGrade فما فوق ← high */
  shiftMinGrade: number;
  shiftHighGrade: number;
  shiftAllowanceLow: number;
  shiftAllowanceHigh: number;
  transportPct: number;
  housingPct: number;
  /** حد أدنى سنوي لبدل السكن */
  housingMinYearly: number;
  sanedPct: number;
  gosiPct: number;
  /** الأجر الخاضع للتأمينات وساند = البيسك × هذا المعامل (7/6 من كعوب وبوابة الموارد) */
  /** الأجر الخاضع = البيسك × أشهر/12: ساكن سكن الشركة 14 (شهران بدل سكن)، وغيره 15 (ثلاثة أشهر) */
  insurableMonthsOn: number;
  insurableMonthsOff: number;
  /** سقف الأجر الشهري الخاضع (ريال) */
  insurableCap: number;
  /** بدل الخطر لموظفي الأمن: نسبة من البيسك */
  hazardPct: number;
  /** القرض الإسكان: نسبة تُخصم من البيسك لمن عليه قرض الإسكان */
  homeLoanPct: number;
  /** كعب الراتب ينزل قبل الراتب بكم يوم (0 = غير محدد) */
  stubDaysBefore: number;
  /** سعر الساعة الافتراضي = البيسك ÷ هذا الرقم */
  hourDivisor: number;
}

export const DEFAULT_PAY_RULES: PayRules = {
  shiftMinGrade: 6,
  shiftHighGrade: 9,
  shiftAllowanceLow: 1400,
  shiftAllowanceHigh: 1750,
  transportPct: 10,
  housingPct: 25,
  housingMinYearly: 35000,
  // 9% (معاشات) و0.75% (ساند) على أجر خاضع = البيسك × 7/6: يطابق كعوب 2022-2026 وحصة الشركة في بوابة الموارد. ساند برمجية فقط ولا تُعرض، وللمستخدم تعديلها لنفسه
  sanedPct: 0.75,
  gosiPct: 9,
  insurableMonthsOn: 14,
  insurableMonthsOff: 15,
  insurableCap: 45000,
  homeLoanPct: 25,
  hazardPct: 15,
  // كعب الراتب ينزل قبل الراتب بيومين (أكّده المالك)
  stubDaysBefore: 2,
  // مثبَّت من كعب شيك حقيقي: سعر الساعة = البيسك × 12 ÷ (365 × 8) = البيسك ÷ 243.33
  hourDivisor: 243.3333,
};

/** قواعد التطبيق مع نسب المستخدم الخاصة (إن وُجدت) */
export function applyOverrides(rules: PayRules, o?: PaySettings['rateOverrides']): PayRules {
  const out = { ...rules };
  if (o) for (const k of Object.keys(o) as OverridableRate[]) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v;
  }
  return out;
}

/** مفاتيح لا تُقرأ من القاعدة: قيمتها من الكود فقط (ساند لا تُعرض ولا تُدار من لوحة المسؤول) */
// ثوابت محسومة من الكعوب: لا تُقرأ من القاعدة (ساند لا تُعرض أصلاً، والتأمينات 9%، وقاسم الساعة 243.33)
const CODE_ONLY: (keyof PayRules)[] = ['sanedPct', 'gosiPct', 'hourDivisor'];

export function mergeRules(r?: Partial<PayRules> | null): PayRules {
  const out = { ...DEFAULT_PAY_RULES };
  if (r) for (const k of Object.keys(out) as (keyof PayRules)[]) {
    if (CODE_ONLY.includes(k)) continue;
    const v = (r as any)[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v;
  }
  return out;
}

/** سعر الساعة: ما أدخله المستخدم، وإلا البيسك ÷ القاسم (افتراضي 243.33 = البيسك×12÷2920) */
export function effectiveRate(settings: PaySettings, rules: PayRules): number | null {
  if (settings.hourlyRate && settings.hourlyRate > 0) return settings.hourlyRate;
  if (settings.basicSalary && settings.basicSalary > 0 && rules.hourDivisor > 0)
    return Math.round((settings.basicSalary / rules.hourDivisor) * 10000) / 10000;
  return null;
}

/** البدلات الشهرية الكاملة قبل أي تناسب */
export interface MonthlyAllowances { shift: number; transport: number; housing: number; hazard: number; total: number;
  /** بدل السكن الذي يستحقه غير الساكن، يظهر للساكن مضافاً ومخصوماً بالمثل (للشفافية، صافيه صفر) */
  housingCompany: number }
export function monthlyAllowances(settings: PaySettings, rules: PayRules): MonthlyAllowances {
  const basic = settings.basicSalary && settings.basicSalary > 0 ? settings.basicSalary : 0;
  const g = settings.grade ?? 0;
  const shift = !settings.allowShift ? 0 : g >= rules.shiftHighGrade ? rules.shiftAllowanceHigh : g >= rules.shiftMinGrade ? rules.shiftAllowanceLow : 0;
  // بدل النقل بحد أدنى 1000 وأقصى 2000 (2500 من الدرجة 16)
  const transport = settings.allowTransport && basic > 0 ? Math.min(Math.max((basic * rules.transportPct) / 100, 1000), g >= 16 ? 2500 : 2000) : 0;
  const housingFull = !settings.allowHousing || basic === 0 ? 0 : Math.max((basic * rules.housingPct * 12) / 100, rules.housingMinYearly) / 12;
  const housing = settings.livesInHousing ? 0 : housingFull;
  // بدل الأمن الصناعي لا يقل عن 750
  const hazard = settings.security && basic > 0 ? Math.max((basic * rules.hazardPct) / 100, 750) : 0;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return { shift: r2(shift), transport: r2(transport), housing: r2(housing), hazard: r2(hazard), total: r2(shift + transport + housing + hazard), housingCompany: 0 };
}

export interface Period {
  from: string; // yyyy-MM-dd
  to: string;
}

/** الفترة التي يقع فيها `today`: تنتهي في cutoffDay (شامل) وتبدأ في اليوم التالي للقفل الراتب السابق */
export function getPeriodFor(today: Date, cutoffDay: number): Period {
  const c = clampCutoff(cutoffDay);
  const y = today.getFullYear();
  const m = today.getMonth();
  // 0 = شهر ميلادي كامل (من 1 إلى آخر يوم)
  if (c === 0) return { from: format(new Date(y, m, 1), 'yyyy-MM-dd'), to: format(new Date(y, m + 1, 0), 'yyyy-MM-dd') };
  const endThis = new Date(y, m, c);
  const end = today.getDate() <= c ? endThis : new Date(y, m + 1, c);
  const prevEnd = new Date(end.getFullYear(), end.getMonth() - 1, c);
  const start = addDays(prevEnd, 1);
  return { from: format(start, 'yyyy-MM-dd'), to: format(end, 'yyyy-MM-dd') };
}

export interface PeriodSummary {
  period: Period;
  workDaysTotal: number;
  workDaysSoFar: number;
  regularHoursSoFar: number;
  regularHoursTotal: number;
  overtimeHours: number;
  overtimeDays: number;
  /** ساعات العمل الإضافي مضروبة بمعاملها */
  weightedOvertimeHours: number;
  overtimePay: number | null;
  /** اليوم السابع بند مستقل: ساعاته الفعلية ومعادلها المالي حتى اليوم */
  seventhHours: number;
  seventhWeighted: number;
  seventhPay: number | null;
  /** أيام الفترة كلها، وما انقضى منها، وأيام الإجازة (أي رمز) فيها وحتى اليوم */
  periodDays: number;
  periodDaysSoFar: number;
  leaveDaysTotal: number;
  leaveDaysSoFar: number;
  /** أيام دوام سقطت بإجازة، وساعاتها */
  leaveWorkDaysTotal: number;
  leaveWorkDaysSoFar: number;
  /** عدد أيام مكافأة السابع المحتسبة حتى اليوم، وقيمة القادم منها (معادلة) للتوقع */
  seventhDays: number;
  futureBonusWeighted: number;
  /** ساعات ناقصة (تأخير/خروج مبكر) مسجّلة في الفترة وقيمتها المخصومة */
  shortHours: number;
  shortDays: number;
  shortPay: number | null;
  /** أيام دوام مخصومة (غياب X/Z) حتى اليوم وفي كل الفترة */
  deductedDaysSoFar: number;
  deductedDaysTotal: number;
  /** ساعات أيام الغياب المخصومة (تراعي الأيام المعدَّلة إلى 12 ساعة) */
  deductedHoursSoFar: number;
  deductedHoursTotal: number;
  byType: { id: string; name: string; hours: number; multiplier: number }[];
}

const parse = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};


/** ساعات أيام عُدّلت ورديتها (yyyy-MM-dd ← 8 أو 12) */
export type DayHours = Record<string, HoursSystem>;

export interface OvertimeRate { id: string; name: string; mult: number }

/**
 * معامل ساعة العمل الإضافي ليوم معيّن. الأسبقية: العطلة (المختارة أو المدخلة بتاريخها) ← يوم الراحة ← رمضان (نظام 12) ← العادي.
 */
export function overtimeRateFor(
  key: string,
  kindId: string | undefined,
  settings: PaySettings,
  isWorkDay: (d: Date) => boolean,
  /** ساعات اليوم إن عُدّلت وردية هذا اليوم إلى 8 أو 12 (تغلب نظام المستخدم العام لهذا اليوم) */
  dayHours?: DayHours,
): OvertimeRate {
  const sys = dayHours?.[key] ?? settings.hoursSystem;
  const base = baseMultiplier(sys);
  const chosen = kindId ? settings.dayTypes.find((x) => x.id === kindId) : undefined;
  if (chosen) return { id: chosen.id, name: chosen.name, mult: chosen.multiplier };
  const hol = settings.holidays.find((h) => h.date === key);
  if (hol) {
    const ty = settings.dayTypes.find((x) => x.id === 'holiday');
    return { id: ty ? ty.id : 'holiday', name: ty ? ty.name : L("عطلة"), mult: ty ? ty.multiplier : 2 };
  }
  const day = parse(key);
  if (!isWorkDay(day) && OFF_DAY_MULTIPLIER > base) return { id: 'off', name: L("يوم راحة"), mult: OFF_DAY_MULTIPLIER };
  if (sys === 12 && isRamadan(day)) return { id: 'ramadan', name: L("رمضان"), mult: RAMADAN_MULTIPLIER };
  return { id: '', name: L("عادي"), mult: base };
}

export function summarize(
  today: Date,
  logs: WorkLogMap,
  settings: PaySettings,
  isWorkDay: (d: Date) => boolean,
  /** فترة معلنة من الشركة تتجاوز تقدير المستخدم */
  periodOverride?: Period,
  /** هل يستحق هذا التاريخ مكافأة اليوم السابع تلقائياً؟ */
  earnsSeventh?: (d: Date) => boolean,
  leaves?: LeaveMap,
  dayHours?: DayHours,
): PeriodSummary {
  const period = periodOverride ?? getPeriodFor(today, settings.cutoffDay);
  const todayKey = dateKey(today);
  let workDaysTotal = 0;
  let workDaysSoFar = 0;
  let deductedDaysSoFar = 0;
  let deductedDaysTotal = 0;
  let deductedHoursSoFar = 0;
  let deductedHoursTotal = 0;
  let regHoursSoFar = 0;
  let regHoursTotal = 0;
  let periodDays = 0;
  let periodDaysSoFar = 0;
  let leaveDaysTotal = 0;
  let leaveDaysSoFar = 0;
  let leaveWorkDaysTotal = 0;
  let leaveWorkDaysSoFar = 0;
  for (let d = parse(period.from); dateKey(d) <= period.to; d = addDays(d, 1)) {
    {
      const kk = dateKey(d);
      const onLeave = !!leaves?.[kk];
      periodDays += 1;
      if (onLeave) leaveDaysTotal += 1;
      if (kk <= todayKey) { periodDaysSoFar += 1; if (onLeave) leaveDaysSoFar += 1; }
      if (onLeave && isWorkDay(d)) {
        leaveWorkDaysTotal += 1;
        if (kk <= todayKey) leaveWorkDaysSoFar += 1;
      }
    }
    if (isWorkDay(d)) {
      workDaysTotal += 1;
      const k = dateKey(d);
      const lc = leaves?.[k];
      const ded = lc != null && !isPaidLeave(lc);
      const hrs = dayHours?.[k] ?? settings.hoursSystem;
      regHoursTotal += hrs;
      if (ded) { deductedDaysTotal += 1; deductedHoursTotal += hrs; }
      if (k <= todayKey) { workDaysSoFar += 1; regHoursSoFar += hrs; if (ded) { deductedDaysSoFar += 1; deductedHoursSoFar += hrs; } }
    }
  }

  const base = baseMultiplier(settings.hoursSystem);
  const buckets = new Map<string, { id: string; name: string; hours: number; multiplier: number }>();
  buckets.set('', { id: '', name: L("عادي"), hours: 0, multiplier: base });
  let overtimeHours = 0;
  let overtimeDays = 0;
  let weighted = 0;
  let shortHours = 0;
  let shortDays = 0;
  for (const k of Object.keys(logs)) {
    if (k < period.from || k > period.to) continue;
    const l = logs[k];
    if (l.shortHours && l.shortHours > 0) { shortHours += l.shortHours; shortDays += 1; }
    if (!(l.overtimeHours > 0)) continue;
    const { id, name, mult } = overtimeRateFor(k, l.kindId, settings, isWorkDay, dayHours);
    if (!buckets.has(id)) buckets.set(id, { id, name, hours: 0, multiplier: mult });
    buckets.get(id)!.hours += l.overtimeHours;
    overtimeHours += l.overtimeHours;
    overtimeDays += 1;
    weighted += l.overtimeHours * mult;
  }

  let seventhDays = 0;
  let seventhHours = 0;
  let seventhWeighted = 0;
  let futureBonusWeighted = 0;
  if (settings.seventhDayBonus && earnsSeventh) {
    for (let d = parse(period.from); dateKey(d) <= period.to; d = addDays(d, 1)) {
      if (!earnsSeventh(d)) continue;
      const k = dateKey(d);
      const r = overtimeRateFor(k, undefined, settings, isWorkDay, dayHours);
      const h = dayHours?.[k] ?? settings.hoursSystem;
      if (k > todayKey) { futureBonusWeighted += h * r.mult; continue; }
      seventhHours += h;
      seventhWeighted += h * r.mult;
      seventhDays += 1;
    }
  }

  const rate = settings.hourlyRate;
  const otRate = settings.overtimeRate && settings.overtimeRate > 0 ? settings.overtimeRate : rate;
  return {
    period,
    workDaysTotal,
    workDaysSoFar,
    regularHoursSoFar: regHoursSoFar,
    regularHoursTotal: regHoursTotal,
    overtimeHours,
    overtimeDays,
    weightedOvertimeHours: weighted,
    overtimePay: otRate && otRate > 0 ? Math.round(weighted * otRate * 100) / 100 : null,
    seventhHours,
    seventhWeighted,
    seventhPay: otRate && otRate > 0 ? Math.round(seventhWeighted * otRate * 100) / 100 : null,
    periodDays,
    periodDaysSoFar,
    leaveDaysTotal,
    leaveDaysSoFar,
    leaveWorkDaysTotal,
    leaveWorkDaysSoFar,
    seventhDays,
    futureBonusWeighted,
    shortHours,
    shortDays,
    shortPay: rate && rate > 0 ? Math.round(shortHours * rate * 100) / 100 : null,
    deductedDaysSoFar,
    deductedDaysTotal,
    deductedHoursSoFar,
    deductedHoursTotal,
    byType: [...buckets.values()].filter((b) => b.hours > 0),
  };
}

// ───────── كعب الراتب: تقدير مالي وتفصيل يومي (إرشادي) ─────────

export interface PayEstimate {
  /** سعر ساعة العمل الإضافي (يساوي rate ما لم يُشمل البدلات) */
  otRate: number | null;
  rate: number | null;
  straightHoursSoFar: number;
  straightHoursTotal: number;
  straightPaySoFar: number | null;
  straightPayTotal: number | null;
  /** خصم أيام الغياب المخصومة (موجب = مقدار الخصم) حتى اليوم وللفترة */
  absenceDeductionSoFar: number;
  absenceDeductionTotal: number;
  /** خصم الساعات الناقصة من البيسك (موجب = مقدار الخصم) */
  shortDeduction: number;
  /** العمل الإضافي اليدوي فقط (بند مستقل عن السابع) */
  overtimePay: number | null;
  /** اليوم السابع بند مستقل: حتى اليوم، وللفترة كلها (يشمل القادم) */
  seventhPaySoFar: number | null;
  seventhPayTotal: number | null;
  /** بدلات محسوبة (شيفت/مواصلات/سكن) بعد تناسب الإجازات: حتى اليوم وللفترة */
  allowanceFull: MonthlyAllowances;
  allowancesCalcSoFar: number;
  allowancesCalcTotal: number;
  /** نسبة تناسب البدلات حتى اليوم وللفترة */
  allowFracSo: number;
  allowFracTot: number;
  /** خصومات محسوبة من القواعد */
  sanedSoFar: number;
  sanedTotal: number;
  gosiSoFar: number;
  gosiTotal: number;
  homeLoan: number;
  savings: number;
  /** بدلات/خصومات يدوية إضافية (إدخال المستخدم) */
  allowances: number;
  deductions: number;
  /** المكتسب حتى اليوم (دوام + عمل إضافي + سابع + بدلات) قبل الخصومات */
  earnedSoFar: number | null;
  /** المتوقع نهاية الفترة قبل الخصومات */
  grossProjected: number | null;
  /** صافي حتى اليوم والمتوقع نهاية الفترة */
  netSoFar: number | null;
  netProjected: number | null;
}

export function estimatePay(s: PeriodSummary, settings: PaySettings, rulesIn?: PayRules): PayEstimate {
  const rules = rulesIn ?? DEFAULT_PAY_RULES;
  const rate = settings.hourlyRate && settings.hourlyRate > 0 ? settings.hourlyRate : null;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const allowances = settings.allowances && settings.allowances > 0 ? settings.allowances : 0;
  const deductions = settings.deductions && settings.deductions > 0 ? settings.deductions : 0;
  const dSo = rate ? r2(s.deductedHoursSoFar * rate) : 0;
  const dTot = rate ? r2(s.deductedHoursTotal * rate) : 0;
  // البيسك شهري ثابت للفترة كلها (كما في كعب الراتب الفعلي)، ويُخصم منه الغياب فقط؛ بلا بيسك: ساعات × سعر الساعة
  const basicFix = settings.basicSalary && settings.basicSalary > 0 ? settings.basicSalary : 0;
  const fracDays = s.periodDays ? s.periodDaysSoFar / s.periodDays : 0;
  const sSo = rate ? r2((basicFix ? basicFix * fracDays : s.regularHoursSoFar * rate) - dSo) : null;
  const sTot = rate ? r2((basicFix ? basicFix : s.regularHoursTotal * rate) - dTot) : null;
  const ot = s.overtimePay;
  const shortDed = s.shortPay ?? 0;
  const sevSo = s.seventhPay;
  const otRate = settings.overtimeRate && settings.overtimeRate > 0 ? settings.overtimeRate : rate;
  const fut = otRate ? r2(s.futureBonusWeighted * otRate) : 0;
  const sevTot = sevSo != null ? r2(sevSo + fut) : null;

  // البدلات: تناسب بحسب الطريقة التي اختارها المستخدم، وكل أيام الإجازة تنقص منها
  const full = monthlyAllowances(settings, rules);
  const H = settings.hoursSystem;
  const clamp01 = (x: number) => Math.min(1.5, Math.max(0, x));
  let fracSo = 0;
  let fracTot = 0;
  if (settings.allowanceMethod === 'workdays') {
    const d = s.workDaysTotal || 1;
    fracSo = clamp01((s.workDaysSoFar - s.leaveWorkDaysSoFar) / d);
    fracTot = clamp01((s.workDaysTotal - s.leaveWorkDaysTotal) / d);
  } else if (settings.allowanceMethod === 'hours') {
    const d = s.regularHoursTotal || 1;
    const extra = s.overtimeHours + s.seventhHours;
    fracSo = clamp01((s.regularHoursSoFar - s.leaveWorkDaysSoFar * H + extra) / d);
    fracTot = clamp01((s.regularHoursTotal - s.leaveWorkDaysTotal * H + extra) / d);
  } else {
    const d = s.periodDays || 1;
    fracSo = clamp01((s.periodDaysSoFar - s.leaveDaysSoFar) / d);
    fracTot = clamp01((s.periodDays - s.leaveDaysTotal) / d);
  }
  const alTot = r2(full.total * fracTot);
  const alSoFar = r2(full.total * fracSo);

  const basic = settings.basicSalary && settings.basicSalary > 0 ? settings.basicSalary : 0;
  const periodFrac = s.periodDays ? s.periodDaysSoFar / s.periodDays : 0;
  const base = (alloc: number, otPay: number, frac: number) => {
    // الأجر الخاضع = البيسك × 14/12 لساكن سكن الشركة أو 15/12 لغيره (طابق الكعوب)، ويضاف إليه ما يختاره المستخدم من الأساس
    const months = settings.livesInHousing ? rules.insurableMonthsOn : rules.insurableMonthsOff;
    let b = basic * frac * (months > 0 ? months / 12 : 1);
    if (rules.insurableCap > 0) b = Math.min(b, rules.insurableCap * frac);
    if (settings.deductionBase !== 'basic') b += alloc;
    if (settings.deductionBase === 'basic_allow_ot') b += otPay;
    return b;
  };
  const otSo = (ot ?? 0) + (sevSo ?? 0);
  const otTot = (ot ?? 0) + (sevTot ?? 0);
  const sP = settings.deductSaned ? rules.sanedPct : 0;
  const gP = settings.deductGosi ? rules.gosiPct : 0;
  const sanedSo = r2((base(alSoFar, otSo, periodFrac) * sP) / 100);
  const sanedTot = r2((base(alTot, otTot, 1) * sP) / 100);
  const gosiSo = r2((base(alSoFar, otSo, periodFrac) * gP) / 100);
  const gosiTot = r2((base(alTot, otTot, 1) * gP) / 100);
  const loan = settings.homeLoan && basic > 0 ? loanInstallmentFor(r2((basic * rules.homeLoanPct) / 100), settings.homeLoanBalance, s.period.to) : 0;
  const sav = settings.savings && settings.savings > 0 ? settings.savings : 0;

  const earned = sSo != null && ot != null ? r2(sSo - shortDed + ot + (sevSo ?? 0) + alSoFar) : null;
  const gross = sTot != null && ot != null ? r2(sTot - shortDed + ot + (sevTot ?? 0) + alTot) : null;
  return {
    rate,
    otRate,
    straightHoursSoFar: s.regularHoursSoFar,
    straightHoursTotal: s.regularHoursTotal,
    straightPaySoFar: sSo,
    straightPayTotal: sTot,
    absenceDeductionSoFar: dSo,
    absenceDeductionTotal: dTot,
    shortDeduction: shortDed,
    overtimePay: ot,
    seventhPaySoFar: sevSo,
    seventhPayTotal: sevTot,
    allowanceFull: full,
    allowancesCalcSoFar: alSoFar,
    allowancesCalcTotal: alTot,
    allowFracSo: fracSo,
    allowFracTot: fracTot,
    sanedSoFar: sanedSo,
    sanedTotal: sanedTot,
    gosiSoFar: gosiSo,
    gosiTotal: gosiTot,
    homeLoan: loan,
    savings: sav,
    allowances,
    deductions,
    earnedSoFar: earned,
    grossProjected: gross,
    netSoFar: earned != null ? r2(earned + allowances - deductions - sanedSo - gosiSo - loan * periodFrac - sav * periodFrac) : null,
    netProjected: gross != null ? r2(gross + allowances - deductions - sanedTot - gosiTot - loan - sav) : null,
  };
}

export interface DailyRow {
  date: string;
  worked: boolean;
  leave?: LeaveCode;
  straightHours: number;
  overtimeHours: number;
  /** ساعات ناقصة مخصومة في هذا اليوم */
  shortHours: number;
  /** ساعات مكافأة اليوم السابع التلقائية (منفصلة عن المسجّل يدوياً) */
  bonusHours: number;
  overtimeMult: number;
  overtimeLabel: string;
  /** مبلغ اليوم (null بلا سعر ساعة) */
  amount: number | null;
  cumulative: number | null;
}

/** تفصيل يومي من بداية الفترة حتى `upTo` (شامل) */
export function dailyBreakdown(
  period: Period,
  upTo: Date,
  logs: WorkLogMap,
  settings: PaySettings,
  isWorkDay: (d: Date) => boolean,
  earnsSeventh?: (d: Date) => boolean,
  leaves?: LeaveMap,
  dayHours?: DayHours,
): DailyRow[] {
  const rate = settings.hourlyRate && settings.hourlyRate > 0 ? settings.hourlyRate : null;
  const otRate = settings.overtimeRate && settings.overtimeRate > 0 ? settings.overtimeRate : rate;
  const last = dateKey(upTo) < period.to ? dateKey(upTo) : period.to;
  let pDays = 0;
  for (let d = parse(period.from); dateKey(d) <= period.to; d = addDays(d, 1)) pDays += 1;
  // البيسك يوزَّع على أيام الفترة كلها (راحة ودوام)
  const basicDay = settings.basicSalary && settings.basicSalary > 0 && pDays > 0 ? Math.round((settings.basicSalary / pDays) * 100) / 100 : null;
  const rows: DailyRow[] = [];
  let cum = 0;
  for (let d = parse(period.from); dateKey(d) <= last; d = addDays(d, 1)) {
    const k = dateKey(d);
    const worked = isWorkDay(d);
    const log = logs[k];
    const lc = leaves?.[k];
    const dh = dayHours?.[k] ?? settings.hoursSystem;
    const straightHours = worked && !(lc && !isPaidLeave(lc)) ? dh : 0;
    const unpaidDay = worked && !!lc && !isPaidLeave(lc);
    const overtimeHours = log ? log.overtimeHours : 0;
    const rt = log && log.overtimeHours > 0 ? overtimeRateFor(k, log.kindId, settings, isWorkDay, dayHours) : null;
    const bonus = settings.seventhDayBonus && earnsSeventh && earnsSeventh(d);
    const bonusHours = bonus ? dh : 0;
    const bonusMult = bonus ? overtimeRateFor(k, undefined, settings, isWorkDay, dayHours).mult : 0;
    const shortHours = log?.shortHours ?? 0;
    const amount = rate
      ? Math.round((((basicDay != null ? 0 : straightHours) - (basicDay != null && unpaidDay ? dh : 0) - shortHours) * rate + ((rt ? overtimeHours * rt.mult : 0) + bonusHours * bonusMult) * (otRate ?? rate) + (basicDay ?? 0)) * 100) / 100
      : null;
    if (amount != null) cum = Math.round((cum + amount) * 100) / 100;
    rows.push({
      date: k, worked, leave: lc, straightHours, overtimeHours, shortHours, bonusHours,
      overtimeMult: rt ? rt.mult : 0, overtimeLabel: rt ? rt.name : '',
      amount, cumulative: amount != null ? cum : null,
    });
  }
  return rows;
}

/** أقرب تاريخ قادم ليوم من الشهر (يُقصّ على 28 لتفادي الشهور القصيرة) */
export function nextOccurrence(today: Date, day: number): { date: string; daysLeft: number } {
  const c = clampCutoff(day);
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (c === 0) {
    const e = new Date(t0.getFullYear(), t0.getMonth() + 1, 0);
    return { date: dateKey(e), daysLeft: Math.round((e.getTime() - t0.getTime()) / 86400000) };
  }
  let d = new Date(t0.getFullYear(), t0.getMonth(), c);
  if (d < t0) d = new Date(t0.getFullYear(), t0.getMonth() + 1, c);
  return { date: dateKey(d), daysLeft: Math.round((d.getTime() - t0.getTime()) / 86400000) };
}

/**
 * مكافأة اليوم السابع: من اليوم الأول إلى السابع من الشفت دوام، فيضاف للسابع عمل إضافي كامل تلقائياً
 * (8 ساعات نظام 8، 12 نظام 12) بشرط ألا ينقطع أحد الأيام السبعة بإجازة/سيك ليف مسجّل في التقويم.
 */
export function earnsSeventhDay(
  d: Date,
  run: (d: Date) => { type: string; dayNumber: number },
  isLeave: (key: string) => boolean,
): boolean {
  const r = run(d);
  if (r.type === 'off' || r.dayNumber !== 7) return false;
  for (let i = 0; i < 7; i++) {
    const day = addDays(d, -i);
    if (run(day).type === 'off' || isLeave(dateKey(day))) return false;
  }
  return true;
}


/** بند في كشف الفترة (للمستند المحفوظ) */
export interface StubLine { kind: 'in' | 'out'; title: string; sub?: string; amount: number }

/** بنود كشف الفترة كاملة (مجاميع الفترة) — دالة نقية، تُحفظ مع لقطة الأرشيف فتبقى كما صدرت */
export function buildStubLines(s: PeriodSummary, e: PayEstimate, settings: PaySettings): StubLine[] {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const out: StubLine[] = [];
  const hasBasic = !!(settings.basicSalary && settings.basicSalary > 0);
  out.push({ kind: 'in', title: hasBasic ? L("الراتب الأساسي (البيسك)") : L("ساعات الدوام"), sub: hasBasic ? L("ثابت للفترة") : L("{0} ساعة", s.regularHoursTotal),
    amount: r2((e.straightPayTotal ?? 0) + e.absenceDeductionTotal) });
  for (const b of s.byType) {
    out.push({ kind: 'in', title: L("عمل إضافي {0}", b.name), sub: L("{0} ساعة × {1}", b.hours, b.multiplier), amount: r2(b.hours * b.multiplier * (e.otRate ?? e.rate ?? 0)) });
  }
  if (e.seventhPayTotal) out.push({ kind: 'in', title: L("اليوم السابع"), sub: L("{0} يوم", s.seventhDays), amount: r2(e.seventhPayTotal) });
  const ratio = e.allowFracTot;
  const al: [string, number][] = [[L("بدل الشيفت"), e.allowanceFull.shift], [L("بدل المواصلات"), e.allowanceFull.transport], [L("بدل السكن"), e.allowanceFull.housing], [L("بدل الخطر"), e.allowanceFull.hazard]];
  for (const [t, v] of al) if (v > 0) out.push({ kind: 'in', title: t, sub: L("بتناسب {0} من {1} يوماً", s.periodDays - s.leaveDaysTotal, s.periodDays), amount: r2(v * ratio) });
  if (e.allowanceFull.housingCompany > 0) out.push({ kind: 'in', title: L("بدل السكن"), sub: L("يُخصم بالمثل لأنك ساكن"), amount: r2(e.allowanceFull.housingCompany * ratio) });
  if (e.allowances > 0) out.push({ kind: 'in', title: L("بدلات أخرى"), sub: L("من إدخالك"), amount: e.allowances });
  if (e.absenceDeductionTotal > 0) out.push({ kind: 'out', title: L("خصم غياب"), sub: L("{0} يوم", s.deductedDaysTotal), amount: e.absenceDeductionTotal });
  if (e.allowanceFull.housingCompany > 0) out.push({ kind: 'out', title: L("سكن الشركة"), sub: L("مقابل بدل السكن"), amount: r2(e.allowanceFull.housingCompany * ratio) });
  if (e.shortDeduction > 0) out.push({ kind: 'out', title: L("ساعات ناقصة"), sub: L("{0} ساعة", s.shortHours), amount: e.shortDeduction });
  if (e.sanedTotal > 0) out.push({ kind: 'out', title: L("ساند"), amount: e.sanedTotal });
  if (e.gosiTotal > 0) out.push({ kind: 'out', title: L("التأمينات"), amount: e.gosiTotal });
  if (e.homeLoan > 0) out.push({ kind: 'out', title: L("قرض الإسكان"), amount: e.homeLoan });
  if (e.savings > 0) out.push({ kind: 'out', title: L("ادخار"), amount: e.savings });
  if (e.deductions > 0) out.push({ kind: 'out', title: L("خصومات أخرى"), sub: L("من إدخالك"), amount: e.deductions });
  return out;
}
