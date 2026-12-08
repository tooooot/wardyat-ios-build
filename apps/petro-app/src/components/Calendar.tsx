import { L } from '@/i18n/L';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths, isSameDay, parseISO } from 'date-fns';
import { ar, enUS } from 'date-fns/locale';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { ShiftGroup, CalendarEvent, ShiftConfig } from '@/types/shift';
import { getShiftForDate } from '@/utils/shiftCalculator';
import { getHijriMonthName } from '@/utils/hijriConverter';
import { CalendarDay } from './CalendarDay';
import { WorkLogMap } from '@/utils/workLogs';

interface CalendarProps {
  selectedGroup: ShiftGroup;
  config: ShiftConfig;
  events: CalendarEvent[];
  hijriPrimary?: boolean;
  workLogs?: WorkLogMap;
  onDayClick?: (date: Date) => void;
}

const WEEKDAYS_AR = [L("أحد"), L("اثنين"), L("ثلاثاء"), L("أربعاء"), L("خميس"), L("جمعة"), L("سبت")];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Calendar({ selectedGroup, config, events, hijriPrimary = false, workLogs, onDayClick }: CalendarProps) {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar') ?? true;
  const locale = isAr ? ar : enUS;
  const weekdays = isAr ? WEEKDAYS_AR : WEEKDAYS_EN;
  const [currentDate, setCurrentDate] = useState(new Date());

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const startDayOfWeek = getDay(monthStart);
  const emptyCells = Array(startDayOfWeek).fill(null);

  const monthLabel = format(currentDate, 'MMMM yyyy', { locale });
  const hijriMonthLabel = getHijriMonthName(currentDate);
  
  const getEventsForDate = (date: Date) => {
    return events.filter(event => isSameDay(parseISO(event.date), date));
  };

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between px-4 py-2 bg-primary text-primary-foreground">
        <button
          onClick={() => setCurrentDate(subMonths(currentDate, 1))}
          className="p-1.5 rounded-lg hover:bg-primary-foreground/20 transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
        
        <div className="text-center">
          <h2 className="text-base font-bold">{monthLabel}</h2>
          <p className="text-xs opacity-80">{hijriMonthLabel}</p>
        </div>
        
        <button
          onClick={() => setCurrentDate(addMonths(currentDate, 1))}
          className="p-1.5 rounded-lg hover:bg-primary-foreground/20 transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="flex-shrink-0 grid grid-cols-7 bg-secondary/50">
        {weekdays.map((day) => (
          <div
            key={day}
            className="text-center text-xs font-semibold text-muted-foreground py-1.5"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1 p-1 bg-background">
        {/* Empty cells */}
        {emptyCells.map((_, index) => (
          <div key={`empty-${index}`} className="rounded-lg bg-muted/20" />
        ))}
        
        {/* Day cells */}
        {days.map((day) => {
          const shiftType = getShiftForDate(day, selectedGroup, config);
          const dayEvents = getEventsForDate(day);
          
          return (
            <CalendarDay
              key={day.toISOString()}
              date={day}
              shiftType={shiftType}
              events={dayEvents}
              hijriPrimary={hijriPrimary}
              overtimeHours={(workLogs?.[format(day, 'yyyy-MM-dd')]?.overtimeHours ?? 0) > 0 ? workLogs![format(day, 'yyyy-MM-dd')].overtimeHours : null}
              shortHours={workLogs?.[format(day, 'yyyy-MM-dd')]?.shortHours ?? null}
              onClick={() => onDayClick?.(day)}
            />
          );
        })}
      </div>
    </div>
  );
}
