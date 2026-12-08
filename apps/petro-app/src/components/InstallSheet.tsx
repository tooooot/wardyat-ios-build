import { DIR, L } from '@/i18n/L';
import { useEffect, useState } from 'react';

const PLAY_URL = 'https://play.google.com/store/apps/details?id=net.wardyat.petro';
const APPLE_URL = 'https://apps.apple.com/sa/app/petro-shifts/id6818854174';
const APK_URL = 'https://apps.wardyat.net/petro/petro.apk';
const KEY = 'petro-install-sheet-closed';
const DAYS = 14;

function closedRecently(): boolean {
  try { const t = Number(localStorage.getItem(KEY) || 0); return !!t && Date.now() - t < DAYS * 864e5; } catch { return false; }
}

/** نافذة منزلقة من الأسفل لمن يفتح الويب/PWA: تحميل التطبيق من المتجر، والويدجت سبب التحميل. تُغلق 14 يوماً. */
export function InstallSheet() {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const android = /Android/i.test(ua);

  useEffect(() => {
    if (closedRecently()) return;
    const t = setTimeout(() => { setShown(true); requestAnimationFrame(() => setOpen(true)); }, 1200);
    return () => clearTimeout(t);
  }, []);

  if (!shown) return null;
  const close = () => {
    setOpen(false);
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* اختياري */ }
    setTimeout(() => setShown(false), 300);
  };
  return (
    <div dir={DIR} role="dialog" aria-label={L("حمّل التطبيق")} data-testid="install-sheet"
      className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 text-[#0f2a4a] shadow-2xl transition-transform duration-300"
      style={{ transform: open ? 'translateY(0)' : 'translateY(110%)', paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))', fontFamily: 'system-ui, sans-serif' }}>
      <button onClick={close} aria-label={L("إغلاق")} className="absolute left-4 top-3 text-2xl leading-none text-[#0f2a4a]/50">×</button>
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#0f2a4a]/15" />
      <h2 className="text-lg font-bold">{L("ورديتك على شاشة جوالك")}</h2>
      <p className="mt-1 text-sm leading-relaxed text-[#0f2a4a]/70">{L("ويدجت التقويم يعرض وردية اليوم والتاريخ الهجري وكم باقي للراتب بدون فتح التطبيق، ومن التطبيق فقط.")}</p>
      <div className="mt-4 grid gap-2">
        {!android && <a href={APPLE_URL} className="flex items-center justify-center gap-2 rounded-xl bg-black py-3 font-semibold text-white">App Store</a>}
        {!ios && <a href={PLAY_URL} className="flex items-center justify-center gap-2 rounded-xl bg-black py-3 font-semibold text-white"><span aria-hidden>▶</span> Google Play</a>}
        {!ios && <a href={APK_URL} download className="rounded-xl border border-[#0f2a4a]/25 py-2.5 text-center text-sm font-semibold">{L("بلا متجر؟ حمّل ملف التطبيق (APK)")}</a>}
      </div>
    </div>
  );
}
