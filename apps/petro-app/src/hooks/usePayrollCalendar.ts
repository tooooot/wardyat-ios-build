import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PayrollEntry } from '@/utils/payrollCalendar';

const CACHE_KEY = 'payroll-calendar-v1';
// الجدول جديد وغير مضمّن في types.ts المولَّدة
const table = () => (supabase as any).from('payroll_calendar');

const load = (): PayrollEntry[] => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
  } catch {
    return [];
  }
};

/** مواعيد الشركة: تُجلب عند الدخول وتُخزَّن محلياً ليعمل الكشف بلا إنترنت */
export function usePayrollCalendar() {
  const [entries, setEntries] = useState<PayrollEntry[]>(load);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { data, error: e } = await table().select('period_end, first_cutoff, stub_date, salary_date, note').order('period_end');
      if (e) throw e;
      const next: PayrollEntry[] = (data ?? []).map((r: any) => ({
        periodEnd: r.period_end, firstCutoff: r.first_cutoff, stubDate: r.stub_date, salaryDate: r.salary_date, note: r.note,
      }));
      setEntries(next);
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    } catch { /* بلا إنترنت — يبقى المخزَّن */ }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  /** للأدمن: إضافة/تعديل فترة (المفتاح يوم قفل الراتب) */
  const save = useCallback(async (e: PayrollEntry) => {
    setError(null);
    const { error: err } = await table().upsert(
      { period_end: e.periodEnd, first_cutoff: e.firstCutoff || null, stub_date: e.stubDate || null, salary_date: e.salaryDate || null, note: e.note || null },
      { onConflict: 'period_end' },
    );
    if (err) { setError(err.message); return false; }
    await refresh();
    return true;
  }, [refresh]);

  const remove = useCallback(async (periodEnd: string) => {
    setError(null);
    const { error: err } = await table().delete().eq('period_end', periodEnd);
    if (err) { setError(err.message); return false; }
    await refresh();
    return true;
  }, [refresh]);

  return { entries, save, remove, refresh, error };
}
