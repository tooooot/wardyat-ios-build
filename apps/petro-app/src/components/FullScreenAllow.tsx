import { DIR, L } from '@/i18n/L';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { isNativeApp } from '@/utils/capacitorPush';

type Plug = { status: () => Promise<{ fullScreenAllowed: boolean }>; openFullScreenSettings: () => Promise<void> };

/**
 * أندرويد 14+: شاشة النداء الكاملة فوق القفل قد لا تُمنح تلقائياً (Google تقيّدها).
 * إن لم تكن مسموحة نعرض زراً يفتح صفحة الإعداد؛ وبدونها يبقى النداء إشعاراً منبثقاً بأزرار.
 */
export function FullScreenAllow() {
  const [needs, setNeeds] = useState(false);
  const [plug, setPlug] = useState<Plug | null>(null);

  useEffect(() => {
    if (!isNativeApp() || (window as any).Capacitor?.getPlatform?.() !== 'android') return;
    let off = false;
    (async () => {
      try {
        const { registerPlugin } = await import('@capacitor/core');
        const p = registerPlugin<Plug>('FootballCall');
        const s = await p.status();
        if (!off) { setPlug(p); setNeeds(!s.fullScreenAllowed); }
      } catch { /* بلا إضافة */ }
    })();
    const onVis = () => { if (document.visibilityState === 'visible') plug?.status().then((s) => setNeeds(!s.fullScreenAllowed)).catch(() => {}); };
    document.addEventListener('visibilitychange', onVis);
    return () => { off = true; document.removeEventListener('visibilitychange', onVis); };
  }, [plug]);

  if (!needs) return null;
  return (
    <div data-testid="fullscreen-allow" className="rounded-2xl border border-amber-400/40 bg-amber-500/5 p-4 space-y-2" dir={DIR}>
      <div className="font-bold text-foreground">{L("📱 اجعل النداء يملأ الشاشة")}</div>
      <p className="text-xs text-muted-foreground leading-relaxed">
        {L("لتظهر شاشة النداء فوق القفل كالمكالمة اسمح بـ«الإشعارات بملء الشاشة» للتطبيق. بدونها يصلك إشعار منبثق بزرّي «جاي معكم / مشغول».")}
      </p>
      <Button size="sm" variant="outline" onClick={() => plug?.openFullScreenSettings()}>{L("فتح الإعداد")}</Button>
    </div>
  );
}
