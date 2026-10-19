export type ReminderTime = '1' | '2' | '3.5';

export interface NotificationSettings {
  enabled: boolean;
  beforeShiftHours: ReminderTime;
  lastOffDayReminder: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  beforeShiftHours: '2',
  lastOffDayReminder: true,
};

export const REMINDER_OPTIONS: { value: ReminderTime; label: string }[] = [
  { value: '1', label: 'ساعة واحدة' },
  { value: '2', label: 'ساعتين' },
  { value: '3.5', label: '٣ ساعات ونص' },
];
