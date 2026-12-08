import { L, isEN } from '@/i18n/L';
import { useState } from 'react';
import { Bell, ShieldCheck, CalendarDays, HelpCircle, ChevronLeft, MessageCircle, Settings, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LanguageToggle } from './LanguageToggle';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { LoginPage } from './LoginPage';
import { useFootballPush } from '@/hooks/useFootballPush';

type Page = 'reminders' | 'events' | 'legend' | 'contact' | 'football' | 'controlpanel';

interface MorePageProps {
  onNavigate: (page: Page) => void;
  onOpenSettings?: () => void;
  /** ملف الكورة للمسجَّل: سكن الشركة (يُخزَّن مع إعدادات الراتب نفسها) */
  livesInHousing?: boolean;
  onSetHousing?: (v: boolean) => void;
  groupLabel?: string;
  /** عدد المهام الحمراء التي تنتظر المسؤول في لوحة التحكم */
  adminTodo?: number;
}

const PRIVACY_URL = 'https://apps.wardyat.net/petro/privacy';

interface Item {
  id: Page | 'settings' | 'privacy';
  title: string;
  description: string;
  icon: typeof Bell;
  color: string;
  bgColor: string;
}

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: L("لوحة التحكم"),
    items: [
      { id: 'controlpanel', title: L("لوحة التحكم"), description: L("العدّاد والمواعيد، الرواتب، الكورة، الأشخاص (لأصحاب الأدوار)"), icon: ShieldCheck, color: 'text-emerald-600', bgColor: 'bg-emerald-500/10' },
    ],
  },
  {
    title: L("حسابي"),
    items: [
      { id: 'settings', title: L("الإعدادات"), description: L("مجموعتي، الجدول المخصص، العرض، تذكير العمل الإضافي"), icon: Settings, color: 'text-slate-500', bgColor: 'bg-slate-500/10' },
      { id: 'reminders', title: L("التنبيهات"), description: L("تنبيهات بداية الدوام والتذكيرات"), icon: Bell, color: 'text-amber-500', bgColor: 'bg-amber-500/10' },
      { id: 'events', title: L("أحداثي"), description: L("إجازاتي ومناسباتي التي أضفتها"), icon: CalendarDays, color: 'text-green-500', bgColor: 'bg-green-500/10' },
      { id: 'football', title: L("الكورة"), description: L("تجمعات كروية حسب ورديتك"), icon: Bell, color: 'text-sky-500', bgColor: 'bg-sky-500/10' },
    ],
  },
  {
    title: L("عن التطبيق"),
    items: [
      { id: 'legend', title: L("شرح الرموز"), description: L("توضيح ألوان ومعاني الدوامات"), icon: HelpCircle, color: 'text-purple-500', bgColor: 'bg-purple-500/10' },
      { id: 'contact', title: L("اتصل بنا"), description: L("تواصل معنا عبر الواتساب"), icon: MessageCircle, color: 'text-green-500', bgColor: 'bg-green-500/10' },
      { id: 'privacy', title: L("سياسة الخصوصية"), description: L("ما نحفظه وما لا نحفظه"), icon: FileText, color: 'text-gray-500', bgColor: 'bg-gray-500/10' },
    ],
  },
];

export function MorePage({ onNavigate, onOpenSettings, livesInHousing = false, onSetHousing, groupLabel, adminTodo = 0 }: MorePageProps) {
  const { user, isAnonymous, roles, isAdmin, canEnterData, canEditCalendar, isLead, signOut, deleteAccount } = useAuth();
  const hasPanel = isAdmin || canEnterData || canEditCalendar || isLead || roles.some((r) => r.role === 'captain');
  const push = useFootballPush();
  const [showDelete, setShowDelete] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  const accountName = (user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || '') as string;
  const initial = (accountName.trim()[0] || '؟').toUpperCase();
  const ROLE_NAMES: Record<string, string> = { admin: L("مدير"), lead_captain: L("كابتن رئيسي"), captain: L("كابتن وردية"), calendar_editor: L("محرر المواعيد"), payroll_editor: L("محرر الرواتب"), moderator: L("مُدخِل بيانات") };
  const roleLabel = Array.from(new Set(roles.map((r) => ROLE_NAMES[r.role]).filter(Boolean))).join(' · ') || L("موظف");

  const visible = (it: Item) =>
    !(it.id === 'controlpanel' && !hasPanel) &&
    !(it.id === 'settings' && !onOpenSettings);

  const open = (it: Item) => {
    if (it.id === 'settings') onOpenSettings?.();
    else if (it.id === 'privacy') window.open(PRIVACY_URL, '_blank', 'noopener');
    else onNavigate(it.id);
  };

  const doDelete = async () => {
    setDeleting(true);
    try { await deleteAccount(); } catch { toast.error(L("تعذّر حذف الحساب، حاول لاحقاً")); setDeleting(false); }
  };

  if (showLogin && (!user || isAnonymous)) {
    return (
      <div>
        <button onClick={() => setShowLogin(false)} className="text-sm text-muted-foreground mb-2">{L("رجوع")}</button>
        <LoginPage />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24">
      {/* الحساب — أول ما يراه المستخدم */}
      {!user ? (
        <div data-testid="account-section" className="p-4 bg-card rounded-xl border border-border space-y-2">
          <div className="font-semibold text-foreground">{L("الحساب اختياري")}</div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {L("العمل الإضافي والراتب والبدلات والإجازات وسعر الساعة محفوظة على جوالك فقط، ولا تُرسل لأي جهة. الحساب يلزم للكورة وتنبيهاتها فقط، وفيه يُحفظ اسمك ومجموعتك وجدول ورديتك لأسبوعين ليعرف التطبيق متى تكون متاحاً.")}
          </p>
          <button data-testid="admin-login" onClick={() => setShowLogin(true)} className="w-full rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground">
            {L("تسجيل الدخول (Google / Apple)")}
          </button>
          <p className="text-[11px] text-muted-foreground">{L("الإدارة وكابتن الكورة يدخلون من هنا أيضاً.")}</p>
        </div>
      ) : (
      <div data-testid="account-section" className="p-4 bg-card rounded-xl border border-border space-y-3">
        {isAnonymous ? (
          <div data-testid="anon-account" className="space-y-2">
            <div className="font-semibold text-foreground">{L("حسابك الصامت")}</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {L("فتح التطبيق أنشأ لجهازك حساباً بلا اسم ولا بريد، ليصلك تنبيه الكورة المناسب لجدولك. سجّل دخولك بـ Google أو Apple إن أردت اسماً وصلاحيات (كابتن/مدير).")}
            </p>
            <button data-testid="admin-login" onClick={() => setShowLogin(true)} className="w-full rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground">
              {L("تسجيل الدخول (Google / Apple)")}
            </button>
          </div>
        ) : (
        <div className="flex items-center gap-3">
          <div aria-hidden className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-bold">{initial}</div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-foreground truncate">{accountName || L("حسابي")}</div>
            <div data-testid="account-role" className="text-xs text-muted-foreground">{roleLabel}</div>
          </div>
          <button data-testid="sign-out" onClick={() => signOut()} className="px-3 py-1.5 rounded-lg border border-border text-sm hover:bg-accent/50">
            {isEN ? 'Sign out' : 'خروج'}
          </button>
        </div>
        )}
        <div data-testid="profile-card" className="rounded-lg bg-secondary/40 p-3 space-y-2">
          <div className="text-xs text-muted-foreground">{L("ملفك للكورة")}{groupLabel ? ` · ${groupLabel}` : ''}</div>
          {onSetHousing && (
            <label className="flex items-center justify-between text-sm">
              {L("أسكن في سكن الشركة (يظهر لي ملعب السكن)")}
              <input data-testid="housing-toggle" type="checkbox" checked={livesInHousing} onChange={(e) => onSetHousing(e.target.checked)} />
            </label>
          )}
          {push.supported && (
            <label className="flex items-center justify-between text-sm">
              {L("نبّهني عند وجود تجمّع كورة مناسب لجدولي")}
              <input data-testid="push-toggle" type="checkbox" checked={push.enabled} disabled={push.busy}
                onChange={(e) => (e.target.checked ? push.enable() : push.disable())} />
            </label>
          )}
          {user && (
            <label className="flex items-center justify-between text-sm">
              {L("أوقف تنبيهات الكورة نهائياً (لست مهتماً)")}
              <input data-testid="football-optout-toggle" type="checkbox" checked={push.optout}
                onChange={(e) => void push.setOptout(e.target.checked)} />
            </label>
          )}
          {push.error && <div className="text-xs text-destructive">{push.error}</div>}
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {L("يُرفع من جدولك: مجموعتك وورديات أسبوعين قادمين (مع تعديلاتك) فقط. الراتب والعمل الإضافي والبدلات تبقى على جوالك.")}
        </p>
        <button onClick={() => setShowDelete((v) => !v)} className="text-xs text-muted-foreground underline">
          {L("إدارة الحساب")}
        </button>
        {showDelete && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
            <div className="text-sm font-semibold text-destructive">{L("حذف الحساب نهائياً")}</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {L("سيُحذف حسابك هذا ولا يمكن التراجع. اكتب «حذف» للتأكيد.")}
            </p>
            <input
              aria-label={L("تأكيد الحذف")}
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <button
              data-testid="delete-account"
              disabled={confirmText.trim() !== L("حذف") || deleting}
              onClick={doDelete}
              className="w-full py-2 rounded-lg bg-destructive text-destructive-foreground text-sm disabled:opacity-40"
            >
              {deleting ? L("جارٍ الحذف…") : L("حذف حسابي نهائياً")}
            </button>
          </div>
        )}
      </div>

      )}

      {isAdmin && (
        <button data-testid="account-add-supervisor" onClick={() => { try { sessionStorage.setItem('petro_panel_start', 'invite'); } catch { /* */ } onNavigate('controlpanel'); }}
          className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground">{L("إضافة مشرف")}</button>
      )}
      {GROUPS.map((g) => {
        const items = g.items.filter(visible);
        if (items.length === 0) return null;
        return (
          <section key={g.title} aria-label={g.title} className="space-y-2">
            <h3 className="text-sm font-bold text-muted-foreground px-1">{g.title}</h3>
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => open(item)}
                className="w-full flex items-center gap-4 p-3.5 bg-card rounded-xl border border-border hover:bg-accent/50 transition-all duration-200 active:scale-[0.98] group"
              >
                <div className={cn('p-2.5 rounded-xl', item.bgColor)}>
                  <item.icon className={cn('w-5 h-5', item.color)} />
                </div>
                <div className="flex-1 text-start">
                  <h4 className="font-semibold text-foreground">{item.title}{item.id === 'controlpanel' && adminTodo > 0 && (<span data-testid="panel-todo-count" className="ms-2 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{adminTodo}</span>)}</h4>
                  <p className="text-xs text-muted-foreground">{item.description}</p>
                </div>
                <ChevronLeft className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
              </button>
            ))}
          </section>
        );
      })}

      <LanguageToggle />

      <p className="text-[11px] text-muted-foreground leading-relaxed px-1">
        {L("هذا التطبيق غير رسمي، وهو اجتهاد شخصي بغرض التسهيل والتحسين. لا يمثل جهة رسمية ولا تتحمل أي جهة مسؤولية دقة المعلومات.")}
      </p>
    </div>
  );
}
