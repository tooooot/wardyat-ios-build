import { L } from '@/i18n/L';
import { ShiftType, SHIFT_LABELS } from '@/types/shift';

export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) {
    console.warn('This browser does not support notifications');
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  return false;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function sendShiftReminder(shiftType: ShiftType, hoursRemaining: number) {
  if (Notification.permission !== 'granted') return;

  const shiftLabel = SHIFT_LABELS[shiftType];
  const title = L("⏰ تذكير بالدوام");
  const body = L("باقي {0} ساعة على وردية {1}", hoursRemaining, shiftLabel);

  new Notification(title, {
    body,
    icon: '/favicon.ico',
    tag: 'shift-reminder',
    requireInteraction: true,
  });
}

export function sendLastOffDayReminder(nextShiftType: ShiftType) {
  if (Notification.permission !== 'granted') return;
  if (nextShiftType === 'off') return;

  const shiftLabel = SHIFT_LABELS[nextShiftType];
  const title = L("📅 غداً دوام!");
  const body = L("غداً تبدأ وردية {0}", shiftLabel);

  new Notification(title, {
    body,
    icon: '/favicon.ico',
    tag: 'last-off-day-reminder',
    requireInteraction: true,
  });
}

export function checkAndScheduleReminders(
  todayShift: ShiftType,
  tomorrowShift: ShiftType,
  beforeShiftHours: number,
  lastOffDayEnabled: boolean
) {
  const now = new Date();
  const currentHour = now.getHours();

  // Shift start times
  const shiftStartHours: Record<Exclude<ShiftType, 'off'>, number> = {
    morning: 6,
    afternoon: 14,
    night: 22,
  };

  // Check if we should send before-shift reminder
  if (todayShift !== 'off') {
    const shiftStart = shiftStartHours[todayShift];
    const reminderHour = shiftStart - beforeShiftHours;
    
    // Send reminder if current hour matches reminder hour
    if (currentHour === Math.floor(reminderHour)) {
      sendShiftReminder(todayShift, beforeShiftHours);
    }
  }

  // Check if today is last off day and tomorrow is work
  if (lastOffDayEnabled && todayShift === 'off' && tomorrowShift !== 'off') {
    // Send at 8 PM (20:00) on last off day
    if (currentHour === 20) {
      sendLastOffDayReminder(tomorrowShift);
    }
  }
}
