import { useCallback, useRef, useState } from 'react';
import {
  WorkLogMap, DEFAULT_OVERTIME_HOURS, clampHours, withOvertime, withoutOvertime, withShortfall, withoutShortfall, withDetails, DetailKey,
} from '@/utils/workLogs';

const LOGS_KEY = 'work-logs-v1';
const DEFAULT_HOURS_KEY = 'overtime-default-hours';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** العمل الإضافي يُحفظ على هذا الجهاز فقط ولا يُرسل لأي سحابة (قرار المستخدم: بلا حساب) */
export function useWorkLogs() {
  const [logs, setLogs] = useState<WorkLogMap>(() => load<WorkLogMap>(LOGS_KEY, {}));
  const [defaultHours, setDefaultHoursState] = useState<number>(() =>
    clampHours(load<number>(DEFAULT_HOURS_KEY, DEFAULT_OVERTIME_HOURS)));
  const logsRef = useRef(logs);
  logsRef.current = logs;

  const persist = (next: WorkLogMap) => {
    logsRef.current = next;
    setLogs(next);
    localStorage.setItem(LOGS_KEY, JSON.stringify(next));
  };

  /** kindId: undefined = أبقِ النوع، null = يوم عادي */
  const setOvertime = useCallback((key: string, hours: number, kindId?: string | null) => {
    const next = withOvertime(logsRef.current, key, hours, kindId);
    persist(next);
  }, []);

  const clearOvertime = useCallback((key: string) => {
    persist(withoutOvertime(logsRef.current, key));
  }, []);

  const setShortfall = useCallback((key: string, hours: number) => { persist(withShortfall(logsRef.current, key, hours)); }, []);
  const clearShortfall = useCallback((key: string) => { persist(withoutShortfall(logsRef.current, key)); }, []);

  const setDetails = useCallback((key: string, patch: Partial<Record<DetailKey, string>>) => { persist(withDetails(logsRef.current, key, patch)); }, []);
  /** استبدال كامل بعد استعادة مدموجة (الدمج يتم خارجاً) */
  const replaceLogs = useCallback((next: WorkLogMap) => { persist(next); }, []);

  const setDefaultHours = useCallback((h: number) => {
    const v = clampHours(h);
    setDefaultHoursState(v);
    localStorage.setItem(DEFAULT_HOURS_KEY, JSON.stringify(v));
  }, []);

  return { logs, setOvertime, clearOvertime, setShortfall, clearShortfall, setDetails, replaceLogs, defaultHours, setDefaultHours };
}
