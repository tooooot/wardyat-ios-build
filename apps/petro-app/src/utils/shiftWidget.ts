/** جسر ويدجت أندرويد وiOS: يحسب جدول الأيام القادمة ويرسله للجانب الأصلي (يعمل هناك بلا إنترنت). */
import { registerPlugin, Capacitor } from '@capacitor/core';
import { addDays, addMonths, startOfMonth, differenceInCalendarDays, format } from 'date-fns';
import { ShiftConfig, ShiftGroup, ShiftType } from '@/types/shift';
import { getShiftRun } from '@/utils/shiftCalculator';

const CODE: Record<ShiftType, string> = { morning: 'm', afternoon: 'a', night: 'n', off: 'o' };
export const WIDGET_DAYS = 60;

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

/** "c1;yyyy-MM-dd,type;..." — من أول الشهر الماضي حتى نهاية الشهر +2؛ يطابق CalendarModel.java */
export function buildCalendarData(from: Date, group: ShiftGroup, config: ShiftConfig): string {
  const start = startOfMonth(addMonths(from, -1));
  const end = addDays(startOfMonth(addMonths(from, 3)), -1);
  const n = differenceInCalendarDays(end, start) + 1;
  const recs: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i);
    recs.push(`${format(d, 'yyyy-MM-dd')},${CODE[getShiftRun(d, group, config).type]}`);
  }
  return 'c1;' + recs.join(';');
}

export type WidgetThemeId = 'petro' | 'dark' | 'ocean' | 'sunset' | 'glass';
export const WIDGET_THEMES: { id: WidgetThemeId; name: string; bg: string; fg: string; accent: string }[] = [
  { id: 'petro', name: 'بترو', bg: '#FFFFFF', fg: '#111827', accent: '#1A8754' },
  { id: 'dark', name: 'داكن', bg: '#111827', fg: '#F9FAFB', accent: '#3CC285' },
  { id: 'ocean', name: 'محيط', bg: '#E0F2FE', fg: '#0C2A43', accent: '#0369A1' },
  { id: 'sunset', name: 'غروب', bg: '#FFEDD5', fg: '#431407', accent: '#C2410C' },
  { id: 'glass', name: 'زجاجي', bg: '#334155', fg: '#FFFFFF', accent: '#6EE7B7' },
];
const THEME_KEY = 'widget-theme';
export function getWidgetTheme(): WidgetThemeId {
  try {
    const v = localStorage.getItem(THEME_KEY) as WidgetThemeId | null;
    return WIDGET_THEMES.some((t) => t.id === v) ? (v as WidgetThemeId) : 'petro';
  } catch { return 'petro'; }
}

interface ShiftWidgetPlugin {
  update(opts: { data: string; cal?: string; theme?: string }): Promise<void>;
  setTheme(opts: { theme: string }): Promise<void>;
}
const ShiftWidget = registerPlugin<ShiftWidgetPlugin>('ShiftWidget');

export const isWidgetPlatform = () => ['android', 'ios'].includes(Capacitor.getPlatform());

/** لا يفعل شيئاً خارج أندرويد وiOS، ولا يرمي أخطاء للواجهة */
export async function syncShiftWidget(group: ShiftGroup, config: ShiftConfig): Promise<void> {
  try {
    if (!isWidgetPlatform()) return;
    const now = new Date();
    await ShiftWidget.update({ data: buildWidgetData(now, group, config), cal: buildCalendarData(now, group, config), theme: getWidgetTheme() });
  } catch {
    /* الويدجت اختياري */
  }
}

/** يحفظ ثيم الويدجت ويطبّقه فوراً (أندرويد) */
export async function setWidgetTheme(id: WidgetThemeId): Promise<void> {
  try { localStorage.setItem(THEME_KEY, id); } catch { /* ignore */ }
  try {
    if (!isWidgetPlatform()) return;
    await ShiftWidget.setTheme({ theme: id });
  } catch { /* الويدجت اختياري */ }
}
