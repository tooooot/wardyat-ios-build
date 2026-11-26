/** سجل العمل الإضافي اليومي — منطق نقي بلا اعتماد على الواجهة */
import { format } from 'date-fns';

export interface WorkLog {
  /** yyyy-MM-dd */
  date: string;
  overtimeHours: number;
  /** ساعات ناقصة (تأخير/خروج مبكر): تُخصم من البيسك بسعر الساعة */
  shortHours?: number;
  /** معرّف نوع اليوم (عطلة…)؛ غيابه = يوم عادي */
  kindId?: string;
  /** وقت أول تسجيل (ISO) — يُختم تلقائياً ولا يتغير بالتعديل */
  recordedAt?: string;
  /** آخر تعديل (ISO) */
  updatedAt?: string;
  /** تفاصيل اختيارية تقوّي السجل كدليل */
  shift?: string;
  inTime?: string;
  outTime?: string;
  approver?: string;
  reason?: string;
}

export const DETAIL_KEYS = ['shift', 'inTime', 'outTime', 'approver', 'reason'] as const;
export type DetailKey = typeof DETAIL_KEYS[number];

/** يختم الوقت: recordedAt يبقى من السجل الأول، وupdatedAt = الآن */
function stamp(prev: WorkLog | undefined, now: Date): Pick<WorkLog, 'recordedAt' | 'updatedAt'> {
  const iso = now.toISOString();
  return { recordedAt: prev?.recordedAt ?? iso, updatedAt: iso };
}

/** يحمل التفاصيل والأختام من السجل السابق إلى الجديد */
function carry(prev: WorkLog | undefined, next: WorkLog, now: Date): WorkLog {
  const out: WorkLog = { ...next, ...stamp(prev, now) };
  for (const k of DETAIL_KEYS) if (prev?.[k]) out[k] = prev[k];
  return out;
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
export function withOvertime(map: WorkLogMap, key: string, hours: number, kindId?: string | null, now: Date = new Date()): WorkLogMap {
  const kind = kindId === undefined ? map[key]?.kindId : kindId ?? undefined;
  const log: WorkLog = { date: key, overtimeHours: clampHours(hours) };
  if (kind) log.kindId = kind;
  if (map[key]?.shortHours) log.shortHours = map[key].shortHours;
  return { ...map, [key]: carry(map[key], log, now) };
}

/** يحفظ تفاصيل يوم (وردية/دخول/خروج/معتمِد/سبب)؛ نص فارغ = حذف الحقل. لا ينشئ سجلاً لا عمل إضافي فيه */
export function withDetails(map: WorkLogMap, key: string, patch: Partial<Record<DetailKey, string>>, now: Date = new Date()): WorkLogMap {
  const cur = map[key];
  if (!cur) return map;
  const next: WorkLog = { ...cur, ...stamp(cur, now) };
  for (const k of DETAIL_KEYS) {
    if (!(k in patch)) continue;
    const v = (patch[k] ?? '').trim().slice(0, 200);
    if (v) next[k] = v; else delete next[k];
  }
  return { ...map, [key]: next };
}

export function withoutOvertime(map: WorkLogMap, key: string): WorkLogMap {
  const { [key]: cur, ...rest } = map;
  // إن بقيت ساعات ناقصة في اليوم نُبقي السجل بلا عمل إضافي
  return cur?.shortHours ? { ...rest, [key]: { date: key, overtimeHours: 0, shortHours: cur.shortHours, recordedAt: cur.recordedAt, updatedAt: new Date().toISOString() } } : rest;
}

export const DEFAULT_SHORT_HOURS = 1;
export const MAX_SHORT_HOURS = 12;

/** ساعات ناقصة ليوم: من 0.5 إلى 12 بخطوة نصف ساعة */
export function withShortfall(map: WorkLogMap, key: string, hours: number, now: Date = new Date()): WorkLogMap {
  const h = Math.min(MAX_SHORT_HOURS, Math.max(MIN_OVERTIME_HOURS, Math.round((Number.isFinite(hours) ? hours : DEFAULT_SHORT_HOURS) * 2) / 2));
  const cur = map[key];
  return { ...map, [key]: { ...(cur ?? { date: key, overtimeHours: 0 }), ...stamp(cur, now), shortHours: h } };
}

export function withoutShortfall(map: WorkLogMap, key: string): WorkLogMap {
  const cur = map[key];
  if (!cur) return map;
  const { shortHours: _s, ...rest } = cur;
  if (!(rest.overtimeHours > 0)) { const { [key]: _r, ...others } = map; return others; }
  return { ...map, [key]: rest };
}

/** مجموع العمل الإضافي في فترة [from, to] شاملة الطرفين (yyyy-MM-dd) */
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
