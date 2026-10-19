/** سجل الأوفرتايم اليومي — منطق نقي بلا اعتماد على الواجهة */
import { format } from 'date-fns';

export interface WorkLog {
  /** yyyy-MM-dd */
  date: string;
  overtimeHours: number;
  /** ساعات ناقصة (تأخير/خروج مبكر): تُخصم من البيسك بسعر الساعة */
  shortHours?: number;
  /** معرّف نوع اليوم (عطلة…)؛ غيابه = يوم عادي */
  kindId?: string;
}

export type WorkLogMap = Record<string, WorkLog>;

export const DEFAULT_OVERTIME_HOURS = 4;
export const MIN_OVERTIME_HOURS = 0.5;
export const MAX_OVERTIME_HOURS = 12;

export const dateKey = (d: Date) => format(d, 'yyyy-MM-dd');

export function clampHours(h: number): number {
  if (!Number.isFinite(h)) return DEFAULT_OVERTIME_HOURS;
  const half = Math.round(h * 2) / 2;
  return Math.min(MAX_OVERTIME_HOURS, Math.max(MIN_OVERTIME_HOURS, half));
}

/** kindId: undefined = أبقِ النوع الحالي، null = اجعله عادياً */
export function withOvertime(map: WorkLogMap, key: string, hours: number, kindId?: string | null): WorkLogMap {
  const kind = kindId === undefined ? map[key]?.kindId : kindId ?? undefined;
  const log: WorkLog = { date: key, overtimeHours: clampHours(hours) };
  if (kind) log.kindId = kind;
  if (map[key]?.shortHours) log.shortHours = map[key].shortHours;
  return { ...map, [key]: log };
}

export function withoutOvertime(map: WorkLogMap, key: string): WorkLogMap {
  const { [key]: cur, ...rest } = map;
  // إن بقيت ساعات ناقصة في اليوم نُبقي السجل بلا أوفرتايم
  return cur?.shortHours ? { ...rest, [key]: { date: key, overtimeHours: 0, shortHours: cur.shortHours } } : rest;
}

export const DEFAULT_SHORT_HOURS = 1;
export const MAX_SHORT_HOURS = 12;

/** ساعات ناقصة ليوم: من 0.5 إلى 12 بخطوة نصف ساعة */
export function withShortfall(map: WorkLogMap, key: string, hours: number): WorkLogMap {
  const h = Math.min(MAX_SHORT_HOURS, Math.max(MIN_OVERTIME_HOURS, Math.round((Number.isFinite(hours) ? hours : DEFAULT_SHORT_HOURS) * 2) / 2));
  const cur = map[key];
  return { ...map, [key]: { ...(cur ?? { date: key, overtimeHours: 0 }), shortHours: h } };
}

export function withoutShortfall(map: WorkLogMap, key: string): WorkLogMap {
  const cur = map[key];
  if (!cur) return map;
  const { shortHours: _s, ...rest } = cur;
  if (!(rest.overtimeHours > 0)) { const { [key]: _r, ...others } = map; return others; }
  return { ...map, [key]: rest };
}

/** مجموع الأوفرتايم في فترة [from, to] شاملة الطرفين (yyyy-MM-dd) */
export function sumOvertime(map: WorkLogMap, from: string, to: string) {
  let hours = 0;
  let days = 0;
  for (const k of Object.keys(map)) {
    if (k >= from && k <= to && map[k].overtimeHours > 0) {
      hours += map[k].overtimeHours;
      days += 1;
    }
  }
  return { hours, days };
}

/** دمج بيانات السحابة مع المحلية: المحلي يغلب عند التعارض (آخر ما أدخله المستخدم) */
export function mergeLogs(local: WorkLogMap, remote: WorkLogMap): WorkLogMap {
  return { ...remote, ...local };
}
