import { useCallback, useState } from 'react';
import { DEFAULT_REMINDER, ReminderSettings } from '@/utils/overtimeReminder';

const KEY = 'overtime-reminder-v1';

function load(): ReminderSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    return raw ? { ...DEFAULT_REMINDER, ...raw, times: { ...DEFAULT_REMINDER.times, ...(raw.times ?? {}) } } : DEFAULT_REMINDER;
  } catch {
    return DEFAULT_REMINDER;
  }
}

export function useReminderSettings() {
  const [settings, setSettings] = useState<ReminderSettings>(load);
  const update = useCallback((patch: Partial<ReminderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch, times: { ...prev.times, ...(patch.times ?? {}) } };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return { settings, update };
}
