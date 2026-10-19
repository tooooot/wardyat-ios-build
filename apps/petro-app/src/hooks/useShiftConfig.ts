import { useState, useEffect } from 'react';
import { ShiftConfig, ShiftGroup, CalendarEvent, DEFAULT_CONFIG } from '@/types/shift';
import { NotificationSettings, DEFAULT_NOTIFICATION_SETTINGS } from '@/types/notifications';

const STORAGE_KEYS = {
  config: 'shift-config',
  group: 'selected-group',
  events: 'calendar-events',
  hasOnboarded: 'has-onboarded',
  hijriPrimary: 'hijri-primary',
  showSchoolHolidays: 'show-school-holidays',
  notificationSettings: 'notification-settings',
  showLegendBar: 'show-legend-bar',
  visibleHolidays: 'visible-holidays',
};

// Default visible holidays - all enabled
const DEFAULT_VISIBLE_HOLIDAYS = ['ramadan', 'eid_fitr', 'eid_adha', 'national_day', 'founding_day', 'school', 'citizen_account'];

export function useShiftConfig() {
  const [config, setConfig] = useState<ShiftConfig>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.config);
    return saved ? JSON.parse(saved) : DEFAULT_CONFIG;
  });

  const [selectedGroup, setSelectedGroup] = useState<ShiftGroup>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.group);
    return (saved as ShiftGroup) || 'A';
  });

  const [events, setEvents] = useState<CalendarEvent[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.events);
    return saved ? JSON.parse(saved) : [];
  });

  const [hasOnboarded, setHasOnboarded] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.hasOnboarded);
    return saved === 'true';
  });

  const [hijriPrimary, setHijriPrimary] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.hijriPrimary);
    return saved === 'true';
  });

  const [showSchoolHolidays, setShowSchoolHolidays] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.showSchoolHolidays);
    return saved !== 'false'; // default to true
  });

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.notificationSettings);
    return saved ? JSON.parse(saved) : DEFAULT_NOTIFICATION_SETTINGS;
  });

  const [showLegendBar, setShowLegendBar] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.showLegendBar);
    return saved !== 'false'; // default to true
  });

  const [visibleHolidays, setVisibleHolidays] = useState<string[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.visibleHolidays);
    if (saved) {
      const parsed = JSON.parse(saved) as string[];
      // Ensure citizen_account is included for existing users
      if (!parsed.includes('citizen_account')) {
        parsed.push('citizen_account');
      }
      return parsed;
    }
    return DEFAULT_VISIBLE_HOLIDAYS;
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.group, selectedGroup);
  }, [selectedGroup]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.events, JSON.stringify(events));
  }, [events]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.hasOnboarded, String(hasOnboarded));
  }, [hasOnboarded]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.hijriPrimary, String(hijriPrimary));
  }, [hijriPrimary]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.showSchoolHolidays, String(showSchoolHolidays));
  }, [showSchoolHolidays]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.notificationSettings, JSON.stringify(notificationSettings));
  }, [notificationSettings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.showLegendBar, String(showLegendBar));
  }, [showLegendBar]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.visibleHolidays, JSON.stringify(visibleHolidays));
  }, [visibleHolidays]);

  const toggleHoliday = (holidayId: string) => {
    setVisibleHolidays(prev => 
      prev.includes(holidayId) 
        ? prev.filter(id => id !== holidayId)
        : [...prev, holidayId]
    );
  };

  const updateConfig = (newConfig: Partial<ShiftConfig>) => {
    setConfig(prev => ({ ...prev, ...newConfig }));
  };

  const addEvent = (event: Omit<CalendarEvent, 'id'>) => {
    const newEvent: CalendarEvent = {
      ...event,
      id: Date.now().toString(),
    };
    setEvents(prev => [...prev, newEvent]);
  };

  /** إجازة/غياب لعدة أيام دفعة واحدة (أو مسحها إن كان title فارغاً) — أيام مفردة بمعرّفات فريدة */
  const setLeaveDays = (dates: string[], title: string | null) => {
    const set = new Set(dates);
    setEvents(prev => {
      const kept = prev.filter(e => !(e.type === 'vacation' && set.has(e.date.slice(0, 10))));
      if (!title) return kept;
      const stamp = Date.now();
      return [...kept, ...dates.map((d, i) => ({ id: `${stamp}-${i}`, title, date: d, type: 'vacation' as const }))];
    });
  };

  const removeEvent = (id: string) => {
    setEvents(prev => prev.filter(e => e.id !== id));
  };

  const updateEvent = (id: string, updates: Partial<CalendarEvent>) => {
    setEvents(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e));
  };

  const completeOnboarding = (group: ShiftGroup) => {
    setSelectedGroup(group);
    setHasOnboarded(true);
  };

  return {
    config,
    updateConfig,
    selectedGroup,
    setSelectedGroup,
    events,
    addEvent,
    setLeaveDays,
    removeEvent,
    updateEvent,
    hasOnboarded,
    completeOnboarding,
    hijriPrimary,
    setHijriPrimary,
    showSchoolHolidays,
    setShowSchoolHolidays,
    notificationSettings,
    setNotificationSettings,
    showLegendBar,
    setShowLegendBar,
    visibleHolidays,
    toggleHoliday,
  };
}
