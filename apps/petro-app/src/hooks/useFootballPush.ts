import { L } from '@/i18n/L';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { isNativeApp } from '@/utils/capacitorPush';

const KEY = 'petro_football_push';
/** 2 = هذه النسخة تفهم رسائل البيانات وتعرض شاشة النداء الكاملة (أندرويد) */
const CLIENT_CAP = 2;
export const FOOTBALL_CHANNEL = 'football_call';
const db = supabase as any; // push_tokens غير مضمّن في types.ts المولَّدة

function platform(): 'android' | 'ios' | null {
  const p = (window as any).Capacitor?.getPlatform?.();
  return p === 'android' || p === 'ios' ? p : null;
}

/** قناة أندرويد عالية الأهمية: تظهر منبثقة فوق التطبيقات وعلى شاشة القفل بصوت واهتزاز (PetroMessagingService ينشئها أيضاً) */
async function ensureChannel(PN: typeof import('@capacitor/push-notifications').PushNotifications) {
  if (platform() !== 'android') return;
  try {
    await PN.createChannel({ id: FOOTBALL_CHANNEL, name: L("نداء الكورة"), description: L("تجمّعات الكورة ونداء الكابتن"), importance: 5, visibility: 1, vibration: true, lights: true });
  } catch { /* القناة موجودة أو غير مدعومة */ }
}

/**
 * تنبيهات الكورة (اختيارية): لا يُطلب إذن الإشعارات ولا يُسجَّل رمز إلا بعد أن يشغّلها المسجَّل بنفسه.
 * أندرويد (FCM) وiOS (APNs مباشرة).
 */
export function useFootballPush() {
  const { user } = useAuth();
  const userId = user?.id;
  const plat = isNativeApp() ? platform() : null;
  const supported = plat === 'android' || plat === 'ios';
  const [enabled, setEnabled] = useState(() => localStorage.getItem(KEY) === '1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** إيقاف نهائي لكل تنبيهات الكورة (profiles.football_optout) — الافتراضي أن كل متاح يصله التنبيه */
  const [optout, setOptoutState] = useState(false);

  const saveToken = useCallback(async (token: string) => {
    if (!userId || !plat) return;
    const { error: e } = await db.from('push_tokens').upsert(
      { token, user_id: userId, platform: plat, client_cap: CLIENT_CAP, updated_at: new Date().toISOString() },
      { onConflict: 'token' },
    );
    if (e) setError(L("تعذّر حفظ رمز التنبيه"));
  }, [userId, plat]);

  // تسجيل الرمز عند كل فتح (الرمز قد يتغيّر) ما دام مفعّلاً ومسجَّلاً
  useEffect(() => {
    if (!supported || !enabled || !userId) return;
    let cancelled = false;
    const handles: { remove: () => Promise<void> }[] = [];
    (async () => {
      try {
        const { PushNotifications } = await import('@capacitor/push-notifications');
        const perm = await PushNotifications.checkPermissions();
        if (perm.receive !== 'granted') return;
        handles.push(await PushNotifications.addListener('registration', (t) => { if (!cancelled) void saveToken(t.value); }));
        handles.push(await PushNotifications.addListener('registrationError', () => { if (!cancelled) setError(L("تعذّر تسجيل الجهاز للتنبيهات")); }));
        await ensureChannel(PushNotifications);
        await PushNotifications.register();
      } catch { /* الإضافة غير متوفرة: لا شيء */ }
    })();
    return () => { cancelled = true; handles.forEach((h) => void h.remove()); };
  }, [supported, enabled, userId, saveToken]);

  useEffect(() => {
    if (!userId) { setOptoutState(false); return; }
    let alive = true;
    db.from('profiles').select('football_optout').eq('id', userId).maybeSingle()
      .then(({ data }: any) => { if (alive) setOptoutState(!!data?.football_optout); });
    return () => { alive = false; };
  }, [userId]);

  const enable = useCallback(async () => {
    if (!supported || !userId) return false;
    setBusy(true); setError(null);
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      const perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') { setError(L("لم يُمنح إذن الإشعارات. فعّله من إعدادات الجوال.")); return false; }
      await ensureChannel(PushNotifications);
      localStorage.setItem(KEY, '1');
      setEnabled(true);
      return true;
    } catch {
      setError(L("التنبيهات غير متاحة في هذا الإصدار"));
      return false;
    } finally { setBusy(false); }
  }, [supported, userId]);

  const disable = useCallback(async () => {
    localStorage.removeItem(KEY);
    setEnabled(false);
    if (!userId || !plat) return;
    // نحذف رموز هذا الجهاز/المستخدم من الخادم ليتوقف الإرسال
    await db.from('push_tokens').delete().eq('user_id', userId).eq('platform', plat);
  }, [userId, plat]);

  const setOptout = useCallback(async (v: boolean) => {
    if (!userId) return false;
    const { error: e } = await db.from('profiles').update({ football_optout: v }).eq('id', userId);
    if (e) { setError(L("تعذّر الحفظ، حاول لاحقاً")); return false; }
    setOptoutState(v);
    if (v) await disable();
    return true;
  }, [userId, disable]);

  // أول دخول على الجوال: نطلب إذن التنبيه مرة واحدة (ما لم يوقف الكورة) ليصل التنبيه لكل متاح لا للمشتركين فقط
  useEffect(() => {
    if (!supported || !userId || enabled || optout) return;
    const AUTO = 'petro_football_push_auto';
    if (localStorage.getItem(AUTO) === '1') return;
    localStorage.setItem(AUTO, '1');
    void enable();
  }, [supported, userId, enabled, optout, enable]);

  return { supported, enabled: enabled && supported, busy, error, enable, disable, optout, setOptout };
}
