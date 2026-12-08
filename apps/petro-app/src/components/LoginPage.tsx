import { L, DIR } from '@/i18n/L';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useAuth, type AuthProvider } from '@/contexts/AuthContext';

export function LoginPage({ embedded = false }: { embedded?: boolean }) {
  const { signIn, isProviderConfigured } = useAuth();
  const [busy, setBusy] = useState<AuthProvider | null>(null);

  async function go(p: AuthProvider) {
    setBusy(p);
    try {
      await signIn(p);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      // إلغاء المستخدم لنافذة الدخول ليس خطأً يستحق رسالة
      if (!/cancel|dismiss|1001|12501/i.test(msg)) toast.error(L("تعذّر تسجيل الدخول، حاول مرة ثانية{0}", msg ? ` (${msg.slice(0, 160)})` : ''));
    } finally {
      setBusy(null);
    }
  }

  const apple = isProviderConfigured('apple');
  const google = isProviderConfigured('google');

  return (
    <div dir={DIR} data-testid="login-page" className={embedded ? 'flex flex-col items-center' : 'min-h-screen flex flex-col items-center justify-center px-6 bg-background'}>
      <div className={embedded ? 'w-full max-w-sm space-y-4 text-center' : 'w-full max-w-sm space-y-8 text-center'}>
        {!embedded && (
          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-foreground">{L("ورديات بترو")}</h1>
            <p className="text-muted-foreground">{L("سجّل دخولك لمتابعة جدول ورديتك وتجمّعات الكورة")}</p>
          </div>
        )}
        <div className="space-y-3">
          {apple && (
            <Button data-testid="login-apple" className="w-full h-12 bg-black text-white hover:bg-black/90" disabled={busy !== null} onClick={() => go('apple')}>
              {busy === 'apple' ? '...' : L("المتابعة باستخدام Apple")}
            </Button>
          )}
          {google && (
            <Button data-testid="login-google" variant="outline" className="w-full h-12" disabled={busy !== null} onClick={() => go('google')}>
              {busy === 'google' ? '...' : L("المتابعة باستخدام Google")}
            </Button>
          )}
          {!apple && !google && (
            <p data-testid="login-unconfigured" className="text-sm text-muted-foreground">{L("تسجيل الدخول غير مُفعّل في هذه النسخة بعد.")}</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {L("باستمرارك توافق على سياسة الخصوصية. نستخدم اسمك وبريدك لتعريفك في تجمّعات الكورة فقط.")}
        </p>
      </div>
    </div>
  );
}
