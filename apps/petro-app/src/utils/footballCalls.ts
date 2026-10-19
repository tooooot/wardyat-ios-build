/**
 * توجيه نداء الكورة إلى الواجهة، من كل مصادره:
 *  1) إشعار وصل والتطبيق مفتوح (pushNotificationReceived)
 *  2) ضغطة على الإشعار أو على زريه (iOS: pushNotificationActionPerformed بمعرّف الإجراء)
 *  3) أندرويد: شاشة النداء الكاملة (CallActivity) أو أزرار الإشعار → حدث `petro-football-action` من MainActivity
 */
import { isNativeApp } from '@/utils/capacitorPush';

export type CallAction = 'open' | 'join' | 'busy';
export interface FootballCallEvent {
  gatheringId?: string;
  fieldId?: string;
  action: CallAction;
  /** gathering = إعلان تجمّع جديد؛ call = الكابتن ينادي «تعال الآن»؛ captain = تنبيه للكابتن (فرصة/اكتمال/قلّة) يفتح لوحته */
  kind: 'gathering' | 'call' | 'captain';
  /** foreground = وصل والتطبيق مفتوح؛ tap = المستخدم ضغط */
  source: 'foreground' | 'tap';
}

type Data = Record<string, unknown> | undefined;
const isCall = (d: Data) => typeof d?.type === 'string' && String(d.type).startsWith('football');
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

export function parseAction(raw: unknown): CallAction {
  return raw === 'join' || raw === 'busy' ? raw : 'open';
}

export function toEvent(d: Data, action: CallAction, source: FootballCallEvent['source']): FootballCallEvent | null {
  if (!isCall(d)) return null;
  return { gatheringId: str(d?.gatheringId), fieldId: str(d?.fieldId), action, source, kind: d?.type === 'football_call' ? 'call' : d?.type === 'football_captain' ? 'captain' : 'gathering' };
}

/** يسجّل المستمعين ويعيد دالة الإزالة. لا يطلب أي إذن. */
export async function subscribeFootballCalls(onCall: (e: FootballCallEvent) => void): Promise<() => void> {
  const cleanups: (() => void)[] = [];

  // أندرويد: حدث من MainActivity (شاشة النداء/أزرار الإشعار) + ما فاتنا قبل تحميل الواجهة
  const onWinEvent = (ev: Event) => {
    const d = (ev as CustomEvent).detail as Data;
    // النوع يأتي من MainActivity؛ الافتراضي إعلان تجمّع (يفتح نافذة الرد) لا نداء «تعال الآن»
    const e = toEvent({ ...(d ?? {}), type: d?.type === 'football_call' ? 'football_call' : 'football_gathering' }, parseAction(d?.action), 'tap');
    if (e) onCall(e);
  };
  window.addEventListener('petro-football-action', onWinEvent);
  cleanups.push(() => window.removeEventListener('petro-football-action', onWinEvent));

  if (!isNativeApp()) return () => cleanups.forEach((c) => c());

  try {
    const { registerPlugin } = await import('@capacitor/core');
    const FootballCall = registerPlugin<{ consume: () => Promise<{ gatheringId?: string; fieldId?: string; action?: string; pending?: boolean }> }>('FootballCall');
    const p = await FootballCall.consume().catch(() => null);
    // (البدء البارد: النوع غير محفوظ، والافتراضي إعلان تجمّع)
    if (p?.pending) onCall({ gatheringId: p.gatheringId, fieldId: p.fieldId, action: parseAction(p.action), source: 'tap', kind: 'gathering' });
  } catch { /* المنصة بلا إضافة FootballCall (iOS) */ }

  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const h1 = await PushNotifications.addListener('pushNotificationReceived', (n) => {
      const e = toEvent(n.data, 'open', 'foreground');
      if (e) onCall(e);
    });
    const h2 = await PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
      // iOS: actionId = join | busy من زرّي الإشعار؛ 'tap' للضغط العادي
      const e = toEvent(a.notification.data, parseAction(a.actionId), 'tap');
      if (e) onCall(e);
    });
    cleanups.push(() => { void h1.remove(); void h2.remove(); });
  } catch { /* الإضافة غير متوفرة */ }

  return () => cleanups.forEach((c) => c());
}
