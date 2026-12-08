import { L, DIR } from '@/i18n/L';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { LoginPage } from '@/components/LoginPage';
import { PENDING_KEY, TOKEN_RE, listenForInvites } from '@/utils/inviteLink';
import { ROLE_NAME, type Role } from '@/components/PeoplePages';

interface Preview { role: Role | null; field_name: string | null; shift_group: string | null; status: string; inviter_name?: string | null }
const REASON: Record<string, string> = { unknown: L("الرابط غير صحيح."), used: L("استُخدم هذا الرابط من قبل."), expired: L("انتهت صلاحية الرابط (٣ أيام). اطلب رابطاً جديداً."), revoked: L("أُلغي هذا الرابط."), own: L("هذه دعوتك أنت. أرسلها لمن دعوته.") };

/** يستقبل رابط الدعوة: يعرض الدور، يطلب الدخول بـ Google/Apple إن لزم، ثم يربط الدور بالحساب. */
export function InviteGate() {
  const { user, isAnonymous, loading, refreshRoles } = useAuth();
  const [token, setToken] = useState<string | null>(() => { try { const t = localStorage.getItem(PENDING_KEY); return t && TOKEN_RE.test(t) ? t : null; } catch { return null; } });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => listenForInvites(setToken), []);
  const close = useCallback(() => { try { localStorage.removeItem(PENDING_KEY); } catch { /* */ } setToken(null); setPreview(null); }, []);

  /** «لاحقاً» يخفيها الآن وتعود عند فتح التطبيق */
  const later = () => { setToken(null); setPreview(null); };

  useEffect(() => {
    if (!token || !user) return;
    (supabase as any).rpc('invite_link_preview', { _token: token }).then((r: any) => setPreview(r.error ? { role: null, field_name: null, shift_group: null, status: 'unknown' } : (r.data?.[0] ?? null)));
  }, [token, user]);

  if (!token || loading) return null;
  const signedIn = !!user && !isAnonymous;

  const accept = async () => {
    setBusy(true);
    const { error } = await (supabase as any).rpc('redeem_role_invite_link', { _token: token });
    setBusy(false);
    if (error) { toast.error(L("تعذّر قبول الدعوة. اطلب رابطاً جديداً.")); close(); return; }
    toast.success(L("صار الدور لك"));
    refreshRoles();
    close();
  };

  const label = preview?.role ? [ROLE_NAME[preview.role], preview.field_name, preview.shift_group ? L("مجموعة {0}", preview.shift_group) : null].filter(Boolean).join(' · ') : '';
  const bad = preview && preview.status !== 'ok' ? (REASON[preview.status] ?? REASON.unknown) : null;

  return (
    <div data-testid="invite-gate" dir={DIR} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center">
      <div className="w-full max-w-sm space-y-4 rounded-t-3xl bg-background p-5 sm:rounded-3xl">
        <div className="text-lg font-bold text-foreground">{L("دعوة لإدارة «ورديات بترو»")}</div>
        {!signedIn ? (
          <>
            <p className="text-sm text-muted-foreground">{L("سجّل الدخول بحسابك ليصير الدور لك.")}</p>
            <LoginPage embedded />
          </>
        ) : !preview ? (
          <p className="text-sm text-muted-foreground">{L("أتحقق من الدعوة…")}</p>
        ) : bad ? (
          <p className="text-sm text-destructive">{bad}</p>
        ) : (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm">{preview.inviter_name && <div className="mb-1 text-muted-foreground">{L("دعاك: {0}", preview.inviter_name)}</div>}{L("دورك:")}{' '}<span className="font-bold text-primary">{label}</span></div>
        )}
        {signedIn && preview?.status === 'ok' && (
          <button data-testid="invite-accept" disabled={busy} onClick={accept} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? L("جارٍ الربط…") : L("اقبل الدعوة")}</button>
        )}
        <button onClick={signedIn && preview?.status === 'ok' ? later : close} className="w-full rounded-xl border border-border py-3 text-sm font-semibold">{signedIn && preview?.status === 'ok' ? L("لاحقاً") : L("إغلاق")}</button>
      </div>
    </div>
  );
}
