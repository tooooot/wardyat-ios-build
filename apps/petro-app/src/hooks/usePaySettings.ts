import { useCallback, useState } from 'react';
import { DEFAULT_PAY_SETTINGS, PaySettings, clampCutoff } from '@/utils/payPeriod';

const KEY = 'pay-settings-v1';

function load(): PaySettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_PAY_SETTINGS;
    const saved = JSON.parse(raw);
    // من أدخل بياناته سابقاً لا يُعاد عليه المعالج
    const had = saved.setupDone ?? !!(saved.basicSalary || saved.hourlyRate);
    return { ...DEFAULT_PAY_SETTINGS, ...saved, setupDone: had };
  } catch {
    return DEFAULT_PAY_SETTINGS;
  }
}

/** إعدادات كشف الفترة — محلية على الجهاز، وتُحفظ فور التعديل */
export function usePaySettings() {
  const [settings, setSettings] = useState<PaySettings>(load);
  const update = useCallback((patch: Partial<PaySettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      next.cutoffDay = clampCutoff(next.cutoffDay);
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return { settings, update };
}
