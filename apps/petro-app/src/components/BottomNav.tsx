import { L } from '@/i18n/L';
import { Briefcase, Wallet, Timer, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';

/** تبويبات الشريط الأربعة: home · countdowns · payperiod · more(حسابي). الباقي شاشات تُفتح من «حسابي». */
export type TabType = 'home' | 'events' | 'countdowns' | 'reminders' | 'football' | 'more' | 'legend' | 'contact' | 'payperiod' | 'controlpanel';

/** الشاشات التي تُفتح من «حسابي» فيبقى زرها مضاءً */
const ACCOUNT_TABS: TabType[] = ['more', 'reminders', 'events', 'legend', 'contact', 'football', 'controlpanel'];

interface BottomNavProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  /**
   * "fixed" = يلتصق بأسفل نافذة المتصفح (مناسب للجوال)
   * "absolute" = يلتصق بأسفل الحاوية (مناسب داخل PhoneFrame)
   */
  position?: 'fixed' | 'absolute';
  /** نقطة حمراء على «كعب الراتب» (يوم نزول الكعب) */
  payBadge?: boolean;
  /** أيام الراتب المتبقية تظهر على زر العدّاد */
  countdownDays?: number;
  /** نقطة حمراء على «حسابي» للمسؤول: ينتظره إجراء في لوحة التحكم */
  adminTodo?: number;
}

interface TabDef {
  id: TabType;
  label: string;
  Icon: typeof Briefcase;
  testId: string;
}

const TABS: TabDef[] = [
  { id: 'home', label: L("الدوام"), Icon: Briefcase, testId: 'nav-home' },
  { id: 'countdowns', label: L("العداد"), Icon: Timer, testId: 'nav-countdowns' },
  { id: 'payperiod', label: L("كعب الراتب"), Icon: Wallet, testId: 'nav-pay' },
  { id: 'more', label: L("حسابي"), Icon: UserRound, testId: 'nav-account' },
];

export function BottomNav({
  activeTab,
  onTabChange,
  position = 'fixed',
  payBadge = false,
  countdownDays,
  adminTodo = 0,
}: BottomNavProps) {
  const positionClass = position === 'absolute' ? 'absolute' : 'fixed';

  return (
    <nav
      className={cn(
        positionClass,
        'bottom-0 left-0 right-0 bg-card/95 backdrop-blur-md border-t border-border shadow-2xl z-40 safe-area-bottom'
      )}
    >
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {TABS.map(({ id, label, Icon, testId }) => {
          const active = id === 'more' ? ACCOUNT_TABS.includes(activeTab) : activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onTabChange(id)}
              data-testid={testId}
              className={cn(
                'flex flex-col items-center justify-center flex-1 h-full transition-all duration-200 active:scale-95',
                active ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <span className="relative">
                <Icon className={cn('w-5 h-5 mb-0.5 transition-transform', active && 'scale-110')} />
                {id === 'countdowns' && countdownDays != null && (
                  <span data-testid="countdown-badge" className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center">
                    {countdownDays}
                  </span>
                )}
                {id === 'payperiod' && payBadge && !active && (
                  <span data-testid="pay-badge" className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full ring-2 ring-card" />
                )}
                {id === 'more' && adminTodo > 0 && (
                  <span data-testid="admin-todo-dot" className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-card" />
                )}
              </span>
              <span className="text-[11px] font-medium">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
