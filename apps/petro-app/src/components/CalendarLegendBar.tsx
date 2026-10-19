import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ShiftLegendItem {
  type: string;
  label: string;
  short: string;
  hours?: string;
  bgColor: string;
  textColor: string;
  description: string;
}

interface HolidayFilter {
  id: string;
  label: string;
  type: string;
  bgColor: string;
  textColor: string;
}

const shiftItems: ShiftLegendItem[] = [
  { 
    type: 'morning', 
    label: 'دوام صبح', 
    short: 'ص', 
    bgColor: 'bg-amber-100 dark:bg-amber-900/50',
    textColor: 'text-amber-600 dark:text-amber-300',
    description: 'وردية الصباح'
  },
  { 
    type: 'afternoon', 
    label: 'دوام افترنون', 
    short: 'م', 
    bgColor: 'bg-orange-100 dark:bg-emerald-900/50',
    textColor: 'text-orange-600 dark:text-emerald-300',
    description: 'وردية المساء'
  },
  { 
    type: 'night', 
    label: 'دوام ليل', 
    short: 'ل', 
    bgColor: 'bg-indigo-100 dark:bg-indigo-900/50',
    textColor: 'text-indigo-600 dark:text-indigo-300',
    description: 'وردية الليل'
  },
  { 
    type: 'off', 
    label: 'راحة', 
    short: 'ر',
    bgColor: 'bg-gray-100 dark:bg-gray-800',
    textColor: 'text-gray-600 dark:text-gray-400',
    description: 'يوم راحة'
  },
];

export const HOLIDAY_FILTERS: HolidayFilter[] = [
  { 
    id: 'ramadan',
    label: 'رمضان', 
    type: 'ramadan',
    bgColor: 'bg-purple-500',
    textColor: 'text-white',
  },
  { 
    id: 'eid_fitr',
    label: 'عيد الفطر', 
    type: 'eid_fitr',
    bgColor: 'bg-pink-500',
    textColor: 'text-white',
  },
  { 
    id: 'eid_adha',
    label: 'عيد الأضحى', 
    type: 'eid_adha',
    bgColor: 'bg-rose-500',
    textColor: 'text-white',
  },
  { 
    id: 'national_day',
    label: 'اليوم الوطني', 
    type: 'national_day',
    bgColor: 'bg-green-600',
    textColor: 'text-white',
  },
  { 
    id: 'founding_day',
    label: 'يوم التأسيس', 
    type: 'founding_day',
    bgColor: 'bg-emerald-600',
    textColor: 'text-white',
  },
  { 
    id: 'school',
    label: 'إجازات مدرسية', 
    type: 'school',
    bgColor: 'bg-orange-500',
    textColor: 'text-white',
  },
];

interface CalendarLegendBarProps {
  visibleHolidays: string[];
  onToggleHoliday: (holidayId: string) => void;
}

export function CalendarLegendBar({ visibleHolidays, onToggleHoliday }: CalendarLegendBarProps) {
  return (
    <div className="w-full overflow-x-auto scrollbar-hide mb-2">
      <div className="flex gap-2 px-1 py-2 min-w-max">
        {/* Shift items - info only */}
        {shiftItems.map((item) => (
          <Popover key={item.type}>
            <PopoverTrigger asChild>
              <button
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full ${item.bgColor} ${item.textColor} text-xs font-medium transition-all hover:scale-105 hover:shadow-md active:scale-95 whitespace-nowrap`}
              >
                <span className="text-sm">{item.short}</span>
                <span>{item.label}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent 
              className="w-auto p-3 text-sm text-center" 
              side="bottom"
              align="center"
            >
              <p className="font-medium">{item.label}</p>
              <p className="text-muted-foreground text-xs mt-1">{item.description}</p>
            </PopoverContent>
          </Popover>
        ))}

        {/* Divider */}
        <div className="w-px bg-border mx-1" />

        {/* Holiday filters - toggleable */}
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
