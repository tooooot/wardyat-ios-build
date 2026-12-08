import { L } from '@/i18n/L';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HolidayFilter {
  id: string;
  label: string;
  type: string;
  bgColor: string;
  textColor: string;
}

export const HOLIDAY_FILTERS: HolidayFilter[] = [
  { 
    id: 'citizen_account',
    label: L("حساب المواطن"), 
    type: 'citizen_account',
    bgColor: 'bg-cyan-500',
    textColor: 'text-white',
  },
  { 
    id: 'ramadan',
    label: L("رمضان"), 
    type: 'ramadan',
    bgColor: 'bg-purple-500',
    textColor: 'text-white',
  },
  { 
    id: 'eid_fitr',
    label: L("عيد الفطر"), 
    type: 'eid_fitr',
    bgColor: 'bg-pink-500',
    textColor: 'text-white',
  },
  { 
    id: 'eid_adha',
    label: L("عيد الأضحى"), 
    type: 'eid_adha',
    bgColor: 'bg-rose-500',
    textColor: 'text-white',
  },
  { 
    id: 'national_day',
    label: L("اليوم الوطني"), 
    type: 'national_day',
    bgColor: 'bg-green-600',
    textColor: 'text-white',
  },
  { 
    id: 'founding_day',
    label: L("يوم التأسيس"), 
    type: 'founding_day',
    bgColor: 'bg-emerald-600',
    textColor: 'text-white',
  },
  { 
    id: 'school',
    label: L("إجازات مدرسية"), 
    type: 'school',
    bgColor: 'bg-orange-500',
    textColor: 'text-white',
  },
];

interface HolidaysLegendBarProps {
  visibleHolidays: string[];
  onToggleHoliday: (holidayId: string) => void;
}

export function HolidaysLegendBar({ visibleHolidays, onToggleHoliday }: HolidaysLegendBarProps) {
  return (
    <div className="w-full overflow-x-auto scrollbar-hide">
      <div className="flex gap-2 px-1 py-2 min-w-max">
        {HOLIDAY_FILTERS.map((holiday) => {
          const isActive = visibleHolidays.includes(holiday.id);
          return (
            <button
              key={holiday.id}
              onClick={() => onToggleHoliday(holiday.id)}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium transition-all hover:scale-105 hover:shadow-md active:scale-95 whitespace-nowrap border-2',
                isActive 
                  ? `${holiday.bgColor} ${holiday.textColor} border-transparent` 
                  : 'bg-muted text-muted-foreground border-dashed border-muted-foreground/30'
              )}
            >
              {isActive && <Check className="w-3 h-3" />}
              <span>{holiday.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
