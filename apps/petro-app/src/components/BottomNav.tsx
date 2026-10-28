import { Plus, Briefcase, Wallet, Menu, Timer } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

export type TabType = 'home' | 'events' | 'countdowns' | 'reminders' | 'sowalif' | 'books' | 'football' | 'more' | 'legend' | 'vacations' | 'contact' | 'payperiod' | 'payrolladmin' | 'calendaradmin' | 'adminhub';

/** الشاشات التي تُفتح من «المزيد» فيبقى زرها مضاءً */
const MORE_TABS: TabType[] = ['more', 'books', 'reminders', 'events', 'legend', 'contact', 'sowalif', 'payrolladmin', 'calendaradmin', 'adminhub'];

interface BottomNavProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  onAddClick: () => void;
  /**
   * "fixed" = يلتصق بأسفل نافذة المتصفح (مناسب للجوال)
   * "absolute" = يلتصق بأسفل الحاوية (مناسب داخل PhoneFrame)
   */
  position?: 'fixed' | 'absolute';
  /** نقطة تنبيه على «كعب الشيك» (يوم نزول الكعب) */
  payBadge?: boolean;
  /** أيام الراتب المتبقية تظهر على زر العدّاد */
  countdownDays?: number;
}

/** كرة قدم (lucide لا تملك أيقونة كرة): دائرة ورقعة مركزية خماسية وخطوط الخياطة */
function SoccerBall({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.2l4.2 3.05-1.6 4.95H9.4L7.8 10.25 12 7.2z" fill="currentColor" stroke="none" />
      <path d="M12 7.2V2.6M16.2 10.25l4.2-1.4M14.6 15.2l2.6 3.7M9.4 15.2l-2.6 3.7M7.8 10.25l-4.2-1.4" />
    </svg>
  );
}

export function BottomNav({
  activeTab,
  onTabChange,
  onAddClick,
  position = 'fixed',
  payBadge = false,
  countdownDays,
}: BottomNavProps) {
  const { t } = useTranslation();
  const positionClass = position === 'absolute' ? 'absolute' : 'fixed';

  return (
    <nav
      className={cn(
        positionClass,
        'bottom-0 left-0 right-0 bg-card/95 backdrop-blur-md border-t border-border shadow-2xl z-40 safe-area-bottom'
      )}
    >
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {/* Home/Shifts Tab */}
        <button
          onClick={() => onTabChange('home')}
          className={cn(
            'flex flex-col items-center justify-center flex-1 h-full transition-all duration-200 active:scale-95',
            activeTab === 'home'
              ? 'text-primary'
              : 'text-muted-foreground'
          )}
        >
          <Briefcase className={cn(
            'w-5 h-5 mb-0.5 transition-transform',
            activeTab === 'home' && 'scale-110'
          )} />
          <span className="text-[11px] font-medium">{t('nav.home')}</span>
        </button>

        {/* Countdown Tab — العدّاد: زر يحبه الناس، يعرض أيام الراتب فوقه */}
        <button
          onClick={() => onTabChange('countdowns')}
          data-testid="nav-countdowns"
          className={cn(
            'flex flex-col items-center justify-center flex-1 h-full transition-all duration-200 active:scale-95',
            activeTab === 'countdowns' ? 'text-primary' : 'text-muted-foreground'
          )}
        >
          <span className="relative">
            <Timer className={cn('w-5 h-5 mb-0.5 transition-transform', activeTab === 'countdowns' && 'scale-110')} />
            {countdownDays != null && (
              <span data-testid="countdown-badge" className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center ring-2 ring-card">
                {countdownDays}
              </span>
            )}
          </span>
          <span className="text-[11px] font-medium">العداد</span>
        </button>

        {/* Football Tab — نداء الكورة (حلّ محل «جرعة» التي انتقلت إلى «المزيد») */}
        <button
          onClick={() => onTabChange('football')}
          data-testid="nav-football"
          className={cn(
            'relative flex flex-col items-center justify-center flex-1 h-full transition-all duration-200 active:scale-95',
            activeTab === 'football'
              ? 'text-primary'
              : 'text-muted-foreground'
          )}
        >
          <span className="relative">
            <SoccerBall className={cn(
              'w-6 h-6 mb-0.5 transition-transform',
              activeTab === 'football' && 'scale-110'
            )} />
          </span>
          <span className="text-[11px] font-medium">{t('nav.football')}</span>
        </button>

        {/* Add Button (Center - Floating) */}
        <div className="flex items-center justify-center px-2">
          <button
            onClick={onAddClick}
            className="w-12 h-12 -mt-6 bg-gradient-to-br from-primary to-primary/80 text-primary-foreground rounded-full shadow-lg flex items-center justify-center hover:shadow-xl transition-all duration-200 active:scale-90 ring-2 ring-background"
          >
            <Plus className="w-6 h-6" strokeWidth={2.5} />
          </button>
        </div>

        {/* Pay stub Tab — كعب الشيك: الشاشة الأهم يوم الراتب */}
        <button
          onClick={() => onTabChange('payperiod')}
          className={cn(
            'flex flex-col items-center justify-center flex-1 h-full transition-all duration-200 active:scale-95',
            activeTab === 'payperiod'
              ? 'text-primary'
              : 'text-muted-foreground'
          )}
        >
          <span className="relative">
            <Wallet className={cn(
              'w-5 h-5 mb-0.5 transition-transform',
              activeTab === 'payperiod' && 'scale-110'
            )} />
            {payBadge && activeTab !== 'payperiod' && (
              <span data-testid="pay-badge" className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full ring-2 ring-card" />
            )}
          </span>
          <span className="text-[11px] font-medium">{t('nav.pay')}</span>
        </button>

        {/* More Tab — Sowalif and Countdowns live here */}
        <button
          onClick={() => onTabChange('more')}
          className={cn(
            'flex flex-col items-center justify-center flex-1 h-full transition-all duration-200 active:scale-95',
            MORE_TABS.includes(activeTab)
              ? 'text-primary'
              : 'text-muted-foreground'
          )}
        >
          <Menu className={cn(
            'w-5 h-5 mb-0.5 transition-transform',
            MORE_TABS.includes(activeTab) && 'scale-110'
          )} />
          <span className="text-[11px] font-medium">{t('nav.more')}</span>
        </button>
      </div>
    </nav>
  );
}
