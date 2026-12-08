import { L } from '@/i18n/L';
/** الجانب الأصلي للتذكير: جدولة إشعارات محلية هادئة وفتح يوم الوردية عند النقر. */
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { ShiftConfig, ShiftGroup } from '@/types/shift';
import { WorkLogMap } from '@/utils/workLogs';
import { PlannedReminder, ReminderSettings, planReminders } from '@/utils/overtimeReminder';

const CHANNEL = 'overtime-reminder';
const KIND = 'overtime';

export const reminderSupported = () => Capacitor.isNativePlatform();

/** يُستدعى فقط عند ضغط المستخدم على التفعيل (لا نطلب الإذن من تلقاء أنفسنا) */
export async function requestReminderPermission(): Promise<boolean> {
  if (!reminderSupported()) return false;
  try {
    const cur = await LocalNotifications.checkPermissions();
    if (cur.display === 'granted') return true;
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

async function cancelOurs() {
  const { notifications } = await LocalNotifications.getPending();
  const ours = notifications.filter((n) => (n.extra as { kind?: string } | undefined)?.kind === KIND);
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
}

/** يُلغي تذكيراتنا القديمة ويجدول الحالية. بلا إذن أو خارج الجهاز: لا شيء، ولا أخطاء للمستخدم. */
export async function syncOvertimeReminders(
  now: Date,
  group: ShiftGroup,
  config: ShiftConfig,
  logs: WorkLogMap,
  settings: ReminderSettings,
): Promise<void> {
  if (!reminderSupported()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await cancelOurs();
    const planned: PlannedReminder[] = planReminders(now, group, config, logs, settings);
    if (planned.length === 0) return;
    if (Capacitor.getPlatform() === 'android') {
      // أهمية منخفضة = بلا صوت ولا اهتزاز (القرار: إشعارات هادئة)
      await LocalNotifications.createChannel({
        id: CHANNEL, name: L("تذكير العمل الإضافي"), description: L("تذكير هادئ بتسجيل العمل الإضافي بعد الوردية"),
        importance: 2, visibility: 1, vibration: false,
      });
    }
    await LocalNotifications.schedule({
      notifications: planned.map((r) => ({
        id: r.id,
        title: L("تسجيل العمل الإضافي"),
        body: L("هل اشتغلت عملاً إضافياً اليوم؟ اضغط لتسجيله."),
        schedule: { at: r.at, allowWhileIdle: true },
        channelId: CHANNEL,
        extra: { kind: KIND, date: r.date },
      })),
    });
  } catch {
    /* التذكير اختياري */
  }
}

/** عند النقر على التذكير: افتح يوم الوردية المعني. يُعيد دالة إزالة المستمع. */
export async function onReminderOpened(cb: (dateKey: string) => void): Promise<() => void> {
  if (!reminderSupported()) return () => {};
  try {
    const h = await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
      const extra = ev.notification.extra as { kind?: string; date?: string } | undefined;
      if (extra?.kind === KIND && extra.date) cb(extra.date);
    });
    return () => { void h.remove(); };
  } catch {
    return () => {};
  }
}
