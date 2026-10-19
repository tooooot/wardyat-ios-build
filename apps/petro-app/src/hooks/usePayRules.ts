import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PayRules, mergeRules } from '@/utils/payPeriod';

const CACHE_KEY = 'pay-rules-v1';
const table = () => (supabase as any).from('payroll_rules');

const load = (): PayRules => {
  try { return mergeRules(JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')); } catch { return mergeRules(null); }
};

/** قواعد الإدارة (بدلات/خصومات/قاسم الساعة): تُجلب عند الفتح وتُخزَّن محلياً، وتعمل افتراضياً بلا إنترنت */
export function usePayRules() {
  const [rules, setRules] = useState<PayRules>(load);
  const refresh = useCallback(async () => {
    try {
      const { data, error } = await table().select('rules').eq('id', 'default').maybeSingle();
      if (error) throw error;
      const r = mergeRules(data?.rules);
      setRules(r);
      localStorage.setItem(CACHE_KEY, JSON.stringify(r));
    } catch { /* بلا إنترنت — يبقى المخزَّن */ }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  /** للأدمن */
  const save = useCallback(async (next: PayRules) => {
    const { error } = await table().upsert({ id: 'default', rules: next, updated_at: new Date().toISOString() }, { onConflict: 'id' });
    if (error) return error.message;
    await refresh();
    return null;
  }, [refresh]);

  return { rules, save, refresh };
}
