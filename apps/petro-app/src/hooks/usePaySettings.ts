import { useCallback, useState } from 'react';
import { DEFAULT_PAY_SETTINGS, HOURS_12_AVAILABLE, PaySettings, clampCutoff } from '@/utils/payPeriod';

const KEY = 'pay-settings-v1';

function load(): PaySettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_PAY_SETTINGS;
    const saved = JSON.parse(raw);
    // من أدخل بياناته سابقاً لا يُعاد عليه المعالج
    const had = saved.setupDone ?? !!(saved.basicSalary || saved.hourlyRate);
    const merged = { ...DEFAULT_PAY_SETTINGS, ...saved, setupDone: had };
    // ترحيل مرة واحدة: من بقي على 15 الافتراضي القديم ينتقل إلى نهاية الشهر (كعوب الشركة تنتهي آخر الشهر)؛ ومن اختار يوماً آخر يبقى عليه
    if (!saved.cutoffV) {
      if (saved.cutoffDay === 15 || saved.cutoffDay == null) merged.cutoffDay = 0;
      merged.cutoffV = 2;
    }
    // من حدد يوماً بنفسه يبقى عليه؛ والبقية على التاريخ الأول (قرار المالك 2026-12-05)
    if (!saved.cutoffSource) merged.cutoffSource = merged.cutoffDay ? 'day' : 'first';
    if (!Array.isArray(merged.annualPayments)) merged.annualPayments = [];
    if (!HOURS_12_AVAILABLE) merged.hoursSystem = 8;
    return merged;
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
      if (!HOURS_12_AVAILABLE) next.hoursSystem = 8;
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return { settings, update };
}
