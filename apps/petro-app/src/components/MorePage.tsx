import { useState } from 'react';
import { Bell, Timer, Wallet, ShieldCheck, CalendarDays, HelpCircle, ChevronLeft, MessageCircle, Settings, FileText, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LanguageToggle } from './LanguageToggle';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { LoginPage } from './LoginPage';
import { useFootballPush } from '@/hooks/useFootballPush';

type Page = 'reminders' | 'countdowns' | 'events' | 'legend' | 'contact' | 'sowalif' | 'payperiod' | 'payrolladmin' | 'calendaradmin' | 'football' | 'books' | 'adminhub';

interface MorePageProps {
  onNavigate: (page: Page) => void;
  onOpenSettings?: () => void;
  /** ملف الكورة للمسجَّل: سكن الشركة (يُخزَّن مع إعدادات الراتب نفسها) */
  livesInHousing?: boolean;
  onSetHousing?: (v: boolean) => void;
  groupLabel?: string;
}

// سوالف (دردشة عامة): تبقى مخفية في المتجرين حتى تُنجز ميزة الإبلاغ والحجب المطلوبة لمراجعة Apple/Google
const SOWALIF_ENABLED = false;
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
    title: 'راتبي',
    items: [
      { id: 'payperiod', title: 'كعب الشيك', description: 'ساعاتي وأوفرتايمي وراتبي المتوقع', icon: Wallet, color: 'text-teal-500', bgColor: 'bg-teal-500/10' },
      { id: 'adminhub', title: 'الإدارة', description: 'الأدوار والكباتن واللاعبون والملاعب وقواعد الكورة والعطل (للمدير)', icon: ShieldCheck, color: 'text-orange-500', bgColor: 'bg-orange-500/10' },
      { id: 'calendaradmin', title: 'المواعيد والأعياد (للمحرر)', description: 'العطل الرسمية والمناسبات وإزاحة دورة الورديات لكل الموظفين', icon: ShieldCheck, color: 'text-sky-500', bgColor: 'bg-sky-500/10' },
      { id: 'payrolladmin', title: 'مواعيد الرواتب (للإدارة)', description: 'إعلان الكت أوف وكعب الشيك والراتب لكل الموظفين', icon: ShieldCheck, color: 'text-rose-500', bgColor: 'bg-rose-500/10' },
    ],
  },
  {
    title: 'أدواتي',
    items: [
      { id: 'settings', title: 'الإعدادات', description: 'مجموعتي، الجدول المخصص، تذكير الأوفرتايم', icon: Settings, color: 'text-slate-500', bgColor: 'bg-slate-500/10' },
      { id: 'reminders', title: 'المنبه', description: 'تنبيهات بداية الدوام والتذكيرات', icon: Bell, color: 'text-amber-500', bgColor: 'bg-amber-500/10' },
      { id: 'countdowns', title: 'العداد', description: 'كم باقي على الراتب والإجازات', icon: Timer, color: 'text-blue-500', bgColor: 'bg-blue-500/10' },
      { id: 'events', title: 'أحداثي', description: 'إجازاتي ومناسباتي التي أضفتها', icon: CalendarDays, color: 'text-green-500', bgColor: 'bg-green-500/10' },
      { id: 'books', title: 'جرعة', description: 'مقاطع قصيرة من الكتب والمعرفة', icon: BookOpen, color: 'text-red-500', bgColor: 'bg-red-500/10' },
      { id: 'sowalif', title: 'سوالف', description: 'دردشة عامة مع زملاء الدوام', icon: MessageCircle, color: 'text-sky-500', bgColor: 'bg-sky-500/10' },
    ],
  },
  {
    title: 'عن التطبيق',
    items: [
      { id: 'legend', title: 'شرح الرموز', description: 'توضيح ألوان ومعاني الدوامات', icon: HelpCircle, color: 'text-purple-500', bgColor: 'bg-purple-500/10' },
      { id: 'contact', title: 'اتصل بنا', description: 'تواصل معنا عبر الواتساب', icon: MessageCircle, color: 'text-green-500', bgColor: 'bg-green-500/10' },
      { id: 'privacy', title: 'سياسة الخصوصية', description: 'ما نحفظه وما لا نحفظه', icon: FileText, color: 'text-gray-500', bgColor: 'bg-gray-500/10' },
    ],
  },
];

export function MorePage({ onNavigate, onOpenSettings, livesInHousing = false, onSetHousing, groupLabel }: MorePageProps) {
  const { user, isAnonymous, roles, isAdmin, canEnterData, canEditCalendar, signOut, deleteAccount } = useAuth();
  const push = useFootballPush();
  const [showDelete, setShowDelete] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  const accountName = (user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || '') as string;
  const initial = (accountName.trim()[0] || '؟').toUpperCase();
  const ROLE_NAMES: Record<string, string> = { admin: 'مدير', lead_captain: 'كابتن رئيسي', captain: 'كابتن وردية', calendar_editor: 'محرر المواعيد', payroll_editor: 'محرر الرواتب', moderator: 'مُدخِل بيانات' };
  const roleLabel = Array.from(new Set(roles.map((r) => ROLE_NAMES[r.role]).filter(Boolean))).join(' · ') || 'موظف';

  const visible = (it: Item) =>
    !(it.id === 'sowalif' && !SOWALIF_ENABLED) &&
    !(it.id === 'payrolladmin' && !canEnterData) &&
    !(it.id === 'calendaradmin' && !canEditCalendar) &&
    !(it.id === 'adminhub' && !isAdmin) &&
    !(it.id === 'settings' && !onOpenSettings);

  const open = (it: Item) => {
    if (it.id === 'settings') onOpenSettings?.();
    else if (it.id === 'privacy') window.open(PRIVACY_URL, '_blank', 'noopener');
    else onNavigate(it.id);
  };

  const doDelete = async () => {
    setDeleting(true);
    try { await deleteAccount(); } catch { toast.error('تعذّر حذف الحساب، حاول لاحقاً'); setDeleting(false); }
  };

  if (showLogin && (!user || isAnonymous)) {
    return (
      <div>
        <button onClick={() => setShowLogin(false)} className="text-sm text-muted-foreground mb-2">رجوع</button>
        <LoginPage />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24">
      {/* الحساب — أول ما يراه المستخدم */}
      {!user ? (
        <div data-testid="account-section" className="p-4 bg-card rounded-xl border border-border space-y-2">
          <div className="font-semibold text-foreground">الحساب اختياري</div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            الأوفرتايم والراتب والبدلات والإجازات وسعر الساعة محفوظة على جوالك فقط، ولا تُرسل لأي جهة. الحساب يلزم للكورة وتنبيهاتها فقط، وفيه يُحفظ اسمك ومجموعتك وجدول ورديتك لأسبوعين ليعرف التطبيق متى تكون متاحاً.
          </p>
          <button data-testid="admin-login" onClick={() => setShowLogin(true)} className="w-full rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground">
            تسجيل الدخول (Google / Apple)
          </button>
          <p className="text-[11px] text-muted-foreground">الإدارة وكابتن الكورة يدخلون من هنا أيضاً.</p>
        </div>
      ) : (
      <div data-testid="account-section" className="p-4 bg-card rounded-xl border border-border space-y-3">
        {isAnonymous ? (
          <div data-testid="anon-account" className="space-y-2">
            <div className="font-semibold text-foreground">حسابك الصامت</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              فتح التطبيق أنشأ لجهازك حساباً بلا اسم ولا بريد، ليصلك تنبيه الكورة المناسب لجدولك. سجّل دخولك بـ Google أو Apple إن أردت اسماً وصلاحيات (كابتن/مدير).
            </p>
            <button data-testid="admin-login" onClick={() => setShowLogin(true)} className="w-full rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground">
              تسجيل الدخول (Google / Apple)
            </button>
          </div>
        ) : (
        <div className="flex items-center gap-3">
          <div aria-hidden className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-bold">{initial}</div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-foreground truncate">{accountName || 'حسابي'}</div>
            <div data-testid="account-role" className="text-xs text-muted-foreground">{roleLabel}</div>
          </div>
          <button data-testid="sign-out" onClick={() => signOut()} className="px-3 py-1.5 rounded-lg border border-border text-sm hover:bg-accent/50">
            خروج
          </button>
        </div>
        )}
        <div data-testid="profile-card" className="rounded-lg bg-secondary/40 p-3 space-y-2">
          <div className="text-xs text-muted-foreground">ملفك للكورة{groupLabel ? ` · ${groupLabel}` : ''}</div>
          {onSetHousing && (
            <label className="flex items-center justify-between text-sm">
              أسكن في سكن الشركة (يظهر لي ملعب السكن)
              <input data-testid="housing-toggle" type="checkbox" checked={livesInHousing} onChange={(e) => onSetHousing(e.target.checked)} />
            </label>
          )}
          {push.supported && (
            <label className="flex items-center justify-between text-sm">
              نبّهني عند وجود تجمّع كورة مناسب لجدولي
              <input data-testid="push-toggle" type="checkbox" checked={push.enabled} disabled={push.busy}
                onChange={(e) => (e.target.checked ? push.enable() : push.disable())} />
            </label>
          )}
          {user && (
            <label className="flex items-center justify-between text-sm">
              أوقف تنبيهات الكورة نهائياً (لست مهتماً)
              <input data-testid="football-optout-toggle" type="checkbox" checked={push.optout}
                onChange={(e) => void push.setOptout(e.target.checked)} />
            </label>
          )}
          {push.error && <div className="text-xs text-destructive">{push.error}</div>}
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          يُرفع من جدولك: مجموعتك وورديات أسبوعين قادمين (مع تعديلاتك) فقط. الراتب والأوفرتايم والبدلات تبقى على جوالك.
        </p>
        <button onClick={() => setShowDelete((v) => !v)} className="text-xs text-muted-foreground underline">
          إدارة الحساب
        </button>
        {showDelete && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
            <div className="text-sm font-semibold text-destructive">حذف الحساب نهائياً</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              سيُحذف حسابك هذا ولا يمكن التراجع. اكتب «حذف» للتأكيد.
            </p>
            <input
              aria-label="تأكيد الحذف"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <button
              data-testid="delete-account"
              disabled={confirmText.trim() !== 'حذف' || deleting}
              onClick={doDelete}
              className="w-full py-2 rounded-lg bg-destructive text-destructive-foreground text-sm disabled:opacity-40"
            >
              {deleting ? 'جارٍ الحذف…' : 'حذف حسابي نهائياً'}
            </button>
          </div>
        )}
      </div>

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
                <div className="flex-1 text-right">
                  <h4 className="font-semibold text-foreground">{item.title}</h4>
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
        هذا التطبيق غير رسمي، وهو اجتهاد شخصي بغرض التسهيل والتحسين. لا يمثل جهة رسمية ولا تتحمل أي جهة مسؤولية دقة المعلومات.
      </p>
    </div>
  );
}
