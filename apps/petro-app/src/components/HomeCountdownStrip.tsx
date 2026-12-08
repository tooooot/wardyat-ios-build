import { L } from '@/i18n/L';
import { useMemo } from 'react';
import { differenceInCalendarDays, parseISO, startOfDay } from 'date-fns';
import { CalendarClock, CalendarHeart, Wallet } from 'lucide-react';
import { CalendarEvent } from '@/types/shift';
import { PayrollEntry, nextDates } from '@/utils/payrollCalendar';
import { getDaysUntilSalary, toArabicNumerals } from '@/utils/shiftCalculator';

interface Props {
  salaryDay: number;
  payroll: PayrollEntry[];
  events: CalendarEvent[];
  onOpen: () => void;
}

/** شريط العدّاد في الرئيسية: كم يوم للراتب وقفل الراتب وأقرب إجازة — يفتح صفحة العدّاد بنقرة */
export function useSalaryDaysLeft(salaryDay: number, payroll: PayrollEntry[]): number {
  return useMemo(() => {
    const next = payroll.length ? nextDates(new Date(), payroll).salary : null;
    return next ? next.daysLeft : getDaysUntilSalary(salaryDay);
  }, [salaryDay, payroll]);
}

export function HomeCountdownStrip({ salaryDay, payroll, events, onOpen }: Props) {
  const salary = useSalaryDaysLeft(salaryDay, payroll);
  const cutoff = useMemo(() => (payroll.length ? nextDates(new Date(), payroll).cutoff : null), [payroll]);
  const nextEvent = useMemo(() => {
    const today = startOfDay(new Date());
    let best: { title: string; days: number } | null = null;
    for (const e of events) {
      let d: Date;
      try { d = parseISO(e.date); } catch { continue; }
      const days = differenceInCalendarDays(d, today);
      if (days >= 0 && (!best || days < best.days)) best = { title: e.title, days };
    }
    return best;
  }, [events]);

  const cell = (icon: React.ReactNode, label: string, days: number | null) => (
    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-card/70 px-2.5 py-1.5">
      <span className="shrink-0 text-event-salary">{icon}</span>
      <div className="min-w-0">
        <div className="truncate text-[10px] text-muted-foreground">{label}</div>
        <div className="text-sm font-bold text-foreground">
          {days == null ? '—' : days === 0 ? L("اليوم") : <>{toArabicNumerals(days)} <span className="text-[10px] font-normal text-muted-foreground">{days === 1 ? L("يوم") : L("أيام")}</span></>}
        </div>
      </div>
    </div>
  );

  return (
    <button
      data-testid="home-countdown"
      onClick={onOpen}
      aria-label={L("فتح العدّاد")}
      className="flex w-full items-stretch gap-2 rounded-2xl border border-event-salary/20 bg-gradient-to-l from-event-salary/15 to-event-salary/5 p-1.5 text-start active:scale-[0.99]"
    >
      {cell(<Wallet className="h-4 w-4" />, L("الراتب"), salary)}
      {cutoff && cell(<CalendarClock className="h-4 w-4" />, L("قفل الراتب"), cutoff.daysLeft)}
      {nextEvent && cell(<CalendarHeart className="h-4 w-4" />, nextEvent.title, nextEvent.days)}
    </button>
  );
}
