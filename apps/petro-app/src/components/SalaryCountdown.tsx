import { getDaysUntilSalary, toArabicNumerals } from '@/utils/shiftCalculator';
import { Wallet } from 'lucide-react';

interface SalaryCountdownProps {
  salaryDay: number;
}

export function SalaryCountdown({ salaryDay }: SalaryCountdownProps) {
  const daysLeft = getDaysUntilSalary(salaryDay);
  
  return (
    <div className="bg-gradient-to-l from-event-salary/15 to-event-salary/5 border border-event-salary/20 rounded-xl p-3 animate-fade-in">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-event-salary/20 flex items-center justify-center flex-shrink-0">
          <Wallet className="w-5 h-5 text-event-salary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted-foreground">موعد الراتب</p>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-foreground">
              {toArabicNumerals(daysLeft)}
            </span>
            <span className="text-sm text-muted-foreground">
              {daysLeft === 1 ? 'يوم' : 'أيام'}
            </span>
          </div>
        </div>
        <div className="text-center bg-card/60 rounded-lg px-3 py-1.5">
          <span className="text-[10px] text-muted-foreground">يوم</span>
          <p className="text-lg font-bold text-foreground">{toArabicNumerals(salaryDay)}</p>
        </div>
      </div>
    </div>
  );
}
