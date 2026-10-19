import { useCallback, useState } from 'react';
import type { StubLine } from '@/utils/payPeriod';

const KEY = 'stub-archive-v1';

/** لقطة كعب فترة منتهية، تُحفظ على الجهاز فلا تتغير بتعديل الإعدادات لاحقاً */
export interface StubSnapshot {
  from: string;
  to: string;
  days: number;
  regularHours: number;
  overtimeHours: number;
  seventhHours: number;
  straight: number | null;
  overtime: number | null;
  seventh: number | null;
  allowances: number;
  deductions: number;
  gross: number | null;
  net: number | null;
  savedAt: string;
  /** بنود الكشف كما صدرت (للمستند) */
  lines?: StubLine[];
  rate?: number | null;
  hoursSystem?: number;
}

const load = (): Record<string, StubSnapshot> => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
};

export function useStubArchive() {
  const [items, setItems] = useState<Record<string, StubSnapshot>>(load);
  const save = useCallback((snaps: StubSnapshot[]) => {
    setItems((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const s of snaps) if (!next[s.to]) { next[s.to] = s; changed = true; }
      if (!changed) return prev;
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  /** حذف الكشوف الأقدم من عدد الأشهر المحدد (توفيراً للمساحة) */
  const prune = useCallback((months: number) => {
    const cut = new Date();
    cut.setMonth(cut.getMonth() - months);
    const cutKey = cut.toISOString().slice(0, 10);
    setItems((prev) => {
      const keep = Object.fromEntries(Object.entries(prev).filter(([to]) => to >= cutKey));
      if (Object.keys(keep).length === Object.keys(prev).length) return prev;
      localStorage.setItem(KEY, JSON.stringify(keep));
      return keep;
    });
  }, []);
  const remove = useCallback((to: string) => {
    setItems((prev) => {
      const next = { ...prev };
      delete next[to];
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return { items, save, remove, prune };
}
