import { L } from '@/i18n/L';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

const GOOGLE_WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined;
const GOOGLE_IOS_CLIENT_ID = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined;

const isWeb = () => (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() === 'web' || !(window as { Capacitor?: unknown }).Capacitor;

export type AuthProvider = 'google' | 'apple';

export type ShiftGroupId = 'A' | 'B' | 'C' | 'D';
export interface RoleRow { role: 'admin' | 'captain' | 'lead_captain' | 'moderator' | 'calendar_editor' | 'payroll_editor'; field_id: string | null; shift_group: ShiftGroupId | null }

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  /** حساب صامت أنشأه التطبيق تلقائياً (بلا Google/Apple): يكفي ليصل تنبيه الكورة حسب جدولك */
  isAnonymous: boolean;
  loading: boolean;
  roles: RoleRow[];
  /** يعيد تحميل الأدوار (بعد قبول دعوة مثلاً) */
  refreshRoles: () => void;
  isAdmin: boolean;
  /** مدير أو مُدخِل بيانات أو محرر رواتب: يضيف مواعيد الرواتب */
  canEnterData: boolean;
  /** مدير أو محرر المواعيد: العطل والمناسبات وإزاحة دورة الورديات */
  canEditCalendar: boolean;
  /** مدير أو محرر الرواتب: قواعد العمل الإضافي والبدلات */
  canEditPayroll: boolean;
  /** كابتن هذا الملعب (أو أدمن). مع group: هل نطاقه يشمل هذه المجموعة؟ (بلا group = أي نطاق على الملعب) */
  isCaptainOf: (fieldId: string, group?: ShiftGroupId | null) => boolean;
  /** مدير أو كابتن رئيسي: يصرّح لكباتن الورديات */
  isLead: boolean;
  /** هل مزوّد الدخول مُهيّأ في هذه النسخة (معرّفات Google/Apple موجودة)؟ */
  isProviderConfigured: (p: AuthProvider) => boolean;
  signIn: (p: AuthProvider) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function randomNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** هوية اللاعب في الكورة = معرّف المستخدم (تعتمد عليها سياسات RLS: device_id = auth.uid()) */
function syncIdentity(user: User | null) {
  try {
    if (!user) return;
    localStorage.setItem('football_device_id', user.id);
    const name = (user.user_metadata?.full_name || user.user_metadata?.name || '') as string;
    if (name && !localStorage.getItem('football_player_name')) {
      localStorage.setItem('football_player_name', name);
    }
  } catch { /* التخزين المحلي غير متاح */ }
}

export function AuthProviderRoot({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<RoleRow[]>([]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      let s = data.session;
      // أول فتح على الجوال بلا جلسة: حساب صامت (بلا شاشة دخول) ليصل التنبيه لكل متاح. لا يُنشأ على الويب.
      if (!s && !isWeb() && localStorage.getItem('petro_no_anon') !== '1') {
        try {
          const r = await supabase.auth.signInAnonymously();
          if (!r.error) s = r.data.session;
        } catch { /* بلا إنترنت: يُعاد المحاولة في الفتح التالي */ }
      }
      syncIdentity(s?.user ?? null);
      setSession(s);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      syncIdentity(next?.user ?? null);
      setSession(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  const [rolesTick, setRolesTick] = useState(0);
  const refreshRoles = useCallback(() => setRolesTick((n) => n + 1), []);
  useEffect(() => {
    if (!userId) { setRoles([]); return; }
    supabase.from('user_roles').select('role, field_id, shift_group').eq('user_id', userId)
      .then(({ data }) => setRoles((data ?? []) as RoleRow[]));
  }, [userId, rolesTick]);

  const isAdmin = roles.some(r => r.role === 'admin');
  const canEnterData = isAdmin || roles.some(r => r.role === 'moderator' || r.role === 'payroll_editor');
  const canEditCalendar = isAdmin || roles.some(r => r.role === 'calendar_editor');
  const canEditPayroll = isAdmin || roles.some(r => r.role === 'payroll_editor');
  const isLead = roles.some(r => r.role === 'admin' || r.role === 'lead_captain');
  const isCaptainOf = useCallback(
    (fieldId: string, group?: ShiftGroupId | null) => roles.some(r => r.role === 'admin'
      || ((r.role === 'captain' || r.role === 'lead_captain') && (r.field_id === null || r.field_id === fieldId)
          && (group === undefined || r.shift_group === null || r.shift_group === group))),
    [roles],
  );

  const isProviderConfigured = useCallback((p: AuthProvider) => {
    // Apple الأصلي لا يحتاج معرّفاً (يكفي bundle id)، لكنه iOS فقط
    if (p === 'apple') return (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() === 'ios';
    return isWeb() || !!GOOGLE_WEB_CLIENT_ID;
  }, []);

  const signIn = useCallback(async (p: AuthProvider) => {
    if (p === 'google' && isWeb()) {
      // المتصفح: دخول Google عبر Supabase (عنوان الرجوع supabase.co/auth/v1/callback مسجَّل عند Google)
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
      if (error) throw error;
      return;
    }
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    if (p === 'google') {
      await SocialLogin.initialize({
        google: { webClientId: GOOGLE_WEB_CLIENT_ID, iOSClientId: GOOGLE_IOS_CLIENT_ID, iOSServerClientId: GOOGLE_WEB_CLIENT_ID, mode: 'online' },
      });
      // بلا scopes: الإضافة تمنعها على أندرويد ما لم تُعدَّل MainActivity ("You CANNOT use scopes without modifying the main activity")،
      // ورمز الهوية (idToken) يحوي البريد والاسم أصلاً.
      const res = await SocialLogin.login({ provider: 'google', options: {} });
      const idToken = (res.result as { idToken?: string | null }).idToken;
      if (!idToken) throw new Error(L("لم يصل رمز الدخول من Google"));
      const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
      if (error) throw error;
      return;
    }
    // Apple: nonce — نمرّر الـ hash لـ Apple والأصل لـ Supabase
    await SocialLogin.initialize({ apple: {} });
    const rawNonce = randomNonce();
    const res = await SocialLogin.login({
      provider: 'apple',
      options: { scopes: ['email', 'name'], nonce: await sha256Hex(rawNonce) },
    });
    const r = res.result as { idToken?: string | null; profile?: { givenName?: string | null; familyName?: string | null } };
    if (!r.idToken) throw new Error(L("لم يصل رمز الدخول من Apple"));
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: r.idToken, nonce: rawNonce });
    if (error) throw error;
    // Apple تعطي الاسم مرة واحدة فقط عند أول دخول — نحفظه فوراً
    const full = [r.profile?.givenName, r.profile?.familyName].filter(Boolean).join(' ');
    if (full) await supabase.auth.updateUser({ data: { full_name: full } });
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    // خروج من حساب Google/Apple: نرجع لحساب صامت جديد في الفتح التالي (لا نُنشئه فوراً حتى لا يظهر كأنه لم يخرج)
    try { localStorage.removeItem('football_device_id'); } catch { /* ignore */ }
  }, []);

  // مطلوب من Apple (5.1.1.v): حذف الحساب من داخل التطبيق
  const deleteAccount = useCallback(async () => {
    const { error } = await supabase.functions.invoke('delete-account');
    if (error) throw error;
    await signOut();
  }, [signOut]);

  const value = useMemo<AuthContextValue>(
    () => ({ session, user: session?.user ?? null, isAnonymous: !!session?.user?.is_anonymous, loading, roles, refreshRoles, isAdmin, canEnterData, canEditCalendar, canEditPayroll, isCaptainOf, isLead, isProviderConfigured, signIn, signOut, deleteAccount }),
    [session, loading, roles, isAdmin, canEnterData, canEditCalendar, canEditPayroll, isCaptainOf, isLead, isProviderConfigured, signIn, signOut, deleteAccount],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProviderRoot');
  return ctx;
}
