import { L } from '@/i18n/L';
/** جسر ويدجت أندرويد وiOS: يحسب جدول الأيام القادمة ويرسله للجانب الأصلي (يعمل هناك بلا إنترنت). */
import { registerPlugin, Capacitor } from '@capacitor/core';
import { addDays, addMonths, startOfMonth, differenceInCalendarDays, format } from 'date-fns';
import { ShiftConfig, ShiftGroup, ShiftType } from '@/types/shift';
import { getShiftRun } from '@/utils/shiftCalculator';
import { toHijri } from '@/utils/hijriConverter';
import type { CalendarEvent } from '@/types/shift';
import type { PayrollEntry } from '@/utils/payrollCalendar';
import { getDaysUntilSalary } from '@/utils/shiftCalculator';
import type { WorkLogMap } from '@/utils/workLogs';
import { COLOR_META, distinctKinds } from '@/utils/eventColors';

const CODE: Record<ShiftType, string> = { morning: 'm', afternoon: 'a', night: 'n', off: 'o' };
export const WIDGET_DAYS = 60;
/** كم شهراً يتصفح ويدجت التقويم للخلف وللأمام (يطابق CalendarModel.MIN/MAX_OFFSET) */
export const WIDGET_CAL_MONTHS = 12;

/** "v1;yyyy-MM-dd,type,day,len,nextType,nextLen;..." — يطابق WidgetModel.java */
export function buildWidgetData(
  from: Date,
  group: ShiftGroup,
  config: ShiftConfig,
  days: number = WIDGET_DAYS,
): string {
  const recs: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    const r = getShiftRun(d, group, config);
    const next = getShiftRun(addDays(d, r.remaining + 1), group, config);
    recs.push([format(d, 'yyyy-MM-dd'), CODE[r.type], r.dayNumber, r.length, CODE[next.type], next.length].join(','));
  }
  return 'v1;' + recs.join(';');
}

export interface WidgetCalendarExtras { events?: CalendarEvent[]; workLogs?: WorkLogMap; payroll?: PayrollEntry[]; salaryDay?: number }

/** "t1;s=yyyy-MM-dd,...;k=yyyy-MM-dd,..." — مواعيد الراتب (s) وكعب الشيك (k) القادمة؛ الويدجت يحسب الأيام المتبقية بنفسه كل يوم */
export function buildTopData(payroll: PayrollEntry[] = [], salaryDay = 27, today: Date = new Date()): string {
  const t = format(today, 'yyyy-MM-dd');
  const pick = (get: (e: PayrollEntry) => string | null) => payroll.map(get).filter((d): d is string => !!d && d >= t).sort().slice(0, 6);
  const sal = pick((e) => e.salaryDate);
  if (!sal.length) sal.push(format(addDays(today, getDaysUntilSalary(salaryDay)), 'yyyy-MM-dd'));
  return `t1;s=${sal.join(',')};k=${pick((e) => e.stubDate).join(',')}`;
}

/**
 * "c1;yyyy-MM-dd,type,hd,hm,hy,ot,sh,vac,strips;..." — سنة للخلف وسنة للأمام؛ يطابق CalendarModel.java.
 * ot/sh ساعات العمل الإضافي والناقص (0 = لا شيء)، vac=1 يوم إجازة مسجّلة، strips ألوان الأحداث hex بلا # مفصولة بـ:
 * نفس ما يعرضه تقويم التطبيق في CalendarDay (شرائط الأحداث، حلقة الإجازة، شارتا +/−).
 */
export function buildCalendarData(from: Date, group: ShiftGroup, config: ShiftConfig, extras: WidgetCalendarExtras = {}): string {
  // سنة للخلف وسنة للأمام ليتصفح المستخدم كما في التطبيق؛ 
  const start = startOfMonth(addMonths(from, -WIDGET_CAL_MONTHS));
  const end = addDays(startOfMonth(addMonths(from, WIDGET_CAL_MONTHS + 1)), -1);
  const n = differenceInCalendarDays(end, start) + 1;
  const byDate = new Map<string, CalendarEvent[]>();
  for (const ev of extras.events ?? []) {
    const k = ev.date.slice(0, 10);
    const list = byDate.get(k);
    if (list) list.push(ev); else byDate.set(k, [ev]);
  }
  const recs: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i);
    const k = format(d, 'yyyy-MM-dd');
    const h = toHijri(d);
    const head = `${k},${CODE[getShiftRun(d, group, config).type]},${h.day},${h.month},${h.year}`;
    const evs = byDate.get(k) ?? [];
    const log = extras.workLogs?.[k];
    const ot = log && log.overtimeHours > 0 ? log.overtimeHours : 0;
    const sh = log?.shortHours && log.shortHours > 0 ? log.shortHours : 0;
    const vac = evs.some((e) => e.type === 'vacation') ? 1 : 0;
    const strips = distinctKinds(evs).map((kd) => COLOR_META[kd].hex.replace('#', '')).join(':');
    // الأيام بلا شيء إضافي تُسجَّل بخمسة حقول فقط لإبقاء الحجم صغيراً في نطاق السنتين
    recs.push(ot || sh || vac || strips ? `${head},${ot},${sh},${vac},${strips}` : head);
  }
  return 'c1;' + recs.join(';');
}

export type WidgetThemeId = 'petro' | 'dark' | 'ocean' | 'sunset' | 'glass';
export const WIDGET_THEMES: { id: WidgetThemeId; name: string; bg: string; fg: string; accent: string }[] = [
  { id: 'petro', name: L("بترو"), bg: '#FFFFFF', fg: '#111827', accent: '#1A8754' },
  { id: 'dark', name: L("داكن"), bg: '#111827', fg: '#F9FAFB', accent: '#3CC285' },
  { id: 'ocean', name: L("محيط"), bg: '#E0F2FE', fg: '#0C2A43', accent: '#0369A1' },
  { id: 'sunset', name: L("غروب"), bg: '#FFEDD5', fg: '#431407', accent: '#C2410C' },
  { id: 'glass', name: L("زجاجي"), bg: '#334155', fg: '#FFFFFF', accent: '#6EE7B7' },
];
const THEME_KEY = 'widget-theme';
export function getWidgetTheme(): WidgetThemeId {
  try {
    const v = localStorage.getItem(THEME_KEY) as WidgetThemeId | null;
    return WIDGET_THEMES.some((t) => t.id === v) ? (v as WidgetThemeId) : 'petro';
  } catch { return 'petro'; }
}

interface ShiftWidgetPlugin {
  takePendingDay(): Promise<{ day?: string }>;
  addListener(ev: 'widgetDay', cb: (d: { day: string }) => void): Promise<{ remove: () => Promise<void> }>;
  update(opts: { data: string; cal?: string; theme?: string; top?: string }): Promise<void>;
  setTheme(opts: { theme: string }): Promise<void>;
  hasWidget(): Promise<{ has: boolean; canPin: boolean }>;
  pinWidget(): Promise<{ requested: boolean }>;
}
const ShiftWidget = registerPlugin<ShiftWidgetPlugin>('ShiftWidget');

export const isWidgetPlatform = () => ['android', 'ios'].includes(Capacitor.getPlatform());

let lastSig = '';
/** لا يفعل شيئاً خارج أندرويد وiOS، ولا يرمي أخطاء للواجهة. يتجاهل الإرسال المكرر لنفس البيانات */
export async function syncShiftWidget(group: ShiftGroup, config: ShiftConfig, extras: WidgetCalendarExtras = {}): Promise<void> {
  try {
    if (!isWidgetPlatform()) return;
    const now = new Date();
    const data = buildWidgetData(now, group, config);
    const cal = buildCalendarData(now, group, config, extras);
    const theme = getWidgetTheme();
    const top = buildTopData(extras.payroll, extras.salaryDay, now);
    const sig = `${format(now, 'yyyy-MM-dd')}|${theme}|${data}|${cal}|${top}`;
    if (sig === lastSig) return;
    lastSig = sig;
    await ShiftWidget.update({ data, cal, theme, top });
  } catch {
    /* الأداة اختياري */
  }
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** الضغط على يوم في ويدجت التقويم: يستدعي cb بمفتاح اليوم (yyyy-MM-dd). يلتقط الضغطة التي فتحت التطبيق من البدء البارد أيضاً. */
export function onWidgetDay(cb: (dayKey: string) => void): () => void {
  if (!isWidgetPlatform()) return () => {};
  const fire = (k: unknown) => { if (typeof k === 'string' && DAY_RE.test(k)) cb(k); };
  const onEvt = (e: Event) => fire((e as CustomEvent).detail);
  window.addEventListener('petro-widget-day', onEvt);
  let remove: (() => Promise<void>) | null = null;
  let alive = true;
  void ShiftWidget.takePendingDay().then((r) => fire(r?.day)).catch(() => {});
  void ShiftWidget.addListener('widgetDay', (d) => fire(d?.day)).then((h) => { if (alive) remove = h.remove; else void h.remove(); }).catch(() => {});
  return () => { alive = false; window.removeEventListener('petro-widget-day', onEvt); if (remove) void remove(); };
}

/** يحفظ ألوان الأداة ويطبّقه فوراً (أندرويد) */
export async function setWidgetTheme(id: WidgetThemeId): Promise<void> {
  try { localStorage.setItem(THEME_KEY, id); } catch { /* ignore */ }
  try {
    if (!isWidgetPlatform()) return;
    await ShiftWidget.setTheme({ theme: id });
  } catch { /* الأداة اختياري */ }
}

/** أندرويد: هل الويدجت على الشاشة، وهل يمكن عرض نافذة النظام للإضافة. iOS: لا واجهة، فنعرض الخطوات فقط */
export async function widgetStatus(): Promise<{ has: boolean; canPin: boolean }> {
  try {
    if (Capacitor.getPlatform() !== 'android') return { has: false, canPin: false };
    return await ShiftWidget.hasWidget();
  } catch { return { has: false, canPin: false }; }
}
export async function requestPinWidget(): Promise<boolean> {
  try { return (await ShiftWidget.pinWidget()).requested; } catch { return false; }
}
