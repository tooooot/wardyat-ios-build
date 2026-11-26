import { useEffect, useRef } from 'react';
import { addDays, format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { ShiftConfig, ShiftGroup } from '@/types/shift';
import { getShiftForDate } from '@/utils/shiftCalculator';

const DAYS_AHEAD = 14;
const db = supabase as any; // الجدول الجديد غير مضمّن في types.ts المولَّدة

/** صفوف الجدول الفعلي (نمط + تعديلات) لـ14 يوماً قادمة — دالة نقية للاختبار */
export function buildScheduleRows(from: Date, group: ShiftGroup, config: ShiftConfig, defaultHours: 8 | 12) {
  const rows: { day: string; shift_type: string; hours: number; source: 'pattern' | 'override' }[] = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const d = addDays(from, i);
    const day = format(d, 'yyyy-MM-dd');
    const ov = config.overrides?.[day];
    rows.push({
      day,
      shift_type: getShiftForDate(d, group, config),
      hours: ov ? ov.hours : defaultHours,
      source: ov ? 'override' : 'pattern',
    });
  }
  return rows;
}

/**
 * للمسجَّلين فقط (الكورة والتنبيهات): يرفع الجدول الفعلي لأسبوعين قادمين وبيانات الملف (المجموعة، السكن).
 * الراتب والعمل الإضافي والبدلات لا تُرفع إطلاقاً.
 */
export function useScheduleSync(config: ShiftConfig, group: ShiftGroup, livesInHousing: boolean, defaultHours: 8 | 12) {
  const { user } = useAuth();
  const last = useRef('');
  const userId = user?.id;

  useEffect(() => {
    if (!userId) { last.current = ''; return; }
    const rows = buildScheduleRows(new Date(), group, config, defaultHours);
    const sig = JSON.stringify([userId, group, livesInHousing, rows]);
    if (sig === last.current) return;
    const t = setTimeout(async () => {
      const [a, b] = await Promise.all([
        db.from('profiles').update({ shift_group: group, lives_in_housing: livesInHousing, updated_at: new Date().toISOString() }).eq('id', userId),
        db.from('schedule_days').upsert(rows.map((r) => ({ ...r, user_id: userId, updated_at: new Date().toISOString() })), { onConflict: 'user_id,day' }),
      ]);
      if (!a.error && !b.error) last.current = sig;
    }, 1500);
    return () => clearTimeout(t);
  }, [userId, group, config, livesInHousing, defaultHours]);
}
