/** تذكير العمل الإضافي: إشعار محلي هادئ بعد نهاية وردية كل يوم دوام (بلا Firebase ولا إنترنت). */
import { addDays, format } from 'date-fns';
import { ShiftConfig, ShiftGroup, ShiftType } from '@/types/shift';
import { getShiftForDate } from '@/utils/shiftCalculator';
import { WorkLogMap } from '@/utils/workLogs';

export interface ReminderSettings {
  enabled: boolean;
  /** وقت التذكير HH:mm لكل وردية — افتراضات غير مؤكدة يعدّلها المستخدم */
  times: Record<Exclude<ShiftType, 'off'>, string>;
}

export const DEFAULT_REMINDER: ReminderSettings = {
  enabled: false, // اختياري: لا نزعج أحداً لم يطلب
  times: { morning: '15:00', afternoon: '22:30', night: '06:30' },
};

/** وردية الليل تنتهي صباح اليوم التالي، فيقع تذكيرها بعد يوم التقويم الذي بدأت فيه */
const NEXT_DAY: Record<Exclude<ShiftType, 'off'>, boolean> = { morning: false, afternoon: false, night: true };

export interface PlannedReminder {
  /** رقم ثابت لكل يوم عمل (yyyymmdd) ليُلغى ويُعاد جدولته دون تكرار */
  id: number;
  at: Date;
  /** يوم الوردية الذي يخصه التذكير (yyyy-MM-dd) */
  date: string;
}

export const DAYS_AHEAD = 14;

export function planReminders(
  now: Date,
  group: ShiftGroup,
  config: ShiftConfig,
  logs: WorkLogMap,
  settings: ReminderSettings,
  daysAhead: number = DAYS_AHEAD,
): PlannedReminder[] {
  if (!settings.enabled) return [];
  const out: PlannedReminder[] = [];
  // نبدأ من أمس: وردية ليل بدأت أمس يقع تذكيرها صباح اليوم
  for (let i = -1; i < daysAhead; i++) {
    const day = addDays(now, i);
    const type = getShiftForDate(day, group, config);
    if (type === 'off') continue;
    const key = format(day, 'yyyy-MM-dd');
    if (logs[key] && logs[key].overtimeHours > 0) continue; // سجّل عمل إضافيه فعلاً
    const m = /^(\d{1,2}):(\d{2})$/.exec(settings.times[type] ?? '');
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) continue;
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate() + (NEXT_DAY[type] ? 1 : 0), Number(m[1]), Number(m[2]), 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    out.push({ id: Number(key.replace(/-/g, '')), at, date: key });
  }
  return out;
}
