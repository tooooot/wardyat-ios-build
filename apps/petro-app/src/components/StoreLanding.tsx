import { DIR, L } from '@/i18n/L';
import { InstallSheet } from '@/components/InstallSheet';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=net.wardyat.petro';
const APPLE_URL = 'https://apps.apple.com/sa/app/petro-shifts/id6818854174';

/** الويب لم يعد تطبيقاً: صفحة واحدة تدعو لتحميل التطبيق من المتجرين */
export function StoreLanding() {
  return (
    <main dir={DIR} className="min-h-screen flex items-center justify-center bg-[#0f2a4a] p-6 text-white" style={{ fontFamily: 'system-ui, sans-serif' }}>
      <div className="w-full max-w-sm space-y-6 text-center">
        <img src="/icons/icon-192x192.png" alt="" width={96} height={96} className="mx-auto rounded-2xl" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        <h1 className="text-2xl font-bold">{L("ورديات بترو")}</h1>
        <p className="text-sm leading-relaxed text-white/80">
          {L("جدول ورديتك، راتبك، وتجمعات الكورة حسب دوامك — في تطبيق على جوالك.")}
        </p>
        <div className="space-y-3">
          <a href={APPLE_URL} className="block rounded-xl bg-white py-3 font-semibold text-[#0f2a4a]">{L("تحميل من App Store")}</a>
          <a href={PLAY_URL} className="block rounded-xl bg-white py-3 font-semibold text-[#0f2a4a]">{L("تحميل من Google Play")}</a>
        </div>
        <a href="https://apps.wardyat.net/petro/petro.apk" download className="block rounded-xl border border-white/50 py-3 font-semibold text-white">{L("جوال هواوي؟ حمّل ملف التطبيق (APK)")}</a>
        <a href="https://apps.wardyat.net/petro/privacy" className="block text-xs text-white/60 underline">{L("سياسة الخصوصية")}</a>
      </div>
      <InstallSheet />
    </main>
  );
}
