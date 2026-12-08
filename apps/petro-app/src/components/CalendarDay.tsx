import { L } from '@/i18n/L';
import { ShiftType, CalendarEvent } from '@/types/shift';
import { cn } from '@/lib/utils';
import { isToday } from 'date-fns';
import { getHijriDay } from '@/utils/hijriConverter';
import { distinctKinds, COLOR_META } from '@/utils/eventColors';

interface CalendarDayProps {
  date: Date;
  shiftType: ShiftType;
  events: CalendarEvent[];
  hijriPrimary?: boolean;
  overtimeHours?: number | null;
  /** ساعات ناقصة (تُخصم) */
  shortHours?: number | null;
  onClick?: () => void;
}

const shiftColors: Record<ShiftType, string> = {
  morning: 'bg-amber-100 dark:bg-amber-900/40',
  afternoon: 'bg-orange-200 dark:bg-orange-900/50',
  night: 'bg-indigo-100 dark:bg-indigo-900/50',
  off: 'bg-gray-100 dark:bg-gray-800',
};

const shiftTextColors: Record<ShiftType, string> = {
  morning: 'text-amber-700 dark:text-amber-200',
  afternoon: 'text-orange-700 dark:text-orange-200',
  night: 'text-indigo-700 dark:text-indigo-200',
  off: 'text-gray-500 dark:text-gray-400',
};

const shiftLabelsShort: Record<ShiftType, string> = {
  morning: L("ص"),
  afternoon: L("م"),
  night: L("ل"),
  off: L("ر"),
};

export function CalendarDay({ date, shiftType, events, hijriPrimary = false, overtimeHours = null, shortHours = null, onClick }: CalendarDayProps) {
  const today = isToday(date);
  const hijriDay = getHijriDay(date);
  const gregorianDay = date.getDate();
  const hasVacation = events.some((e) => e.type === 'vacation');

  const primaryDay = hijriPrimary ? hijriDay : gregorianDay;
  const secondaryDay = hijriPrimary ? gregorianDay : hijriDay;

  // Up to 4 distinct event kinds for the multi-stripe footer
  const kinds = distinctKinds(events);

  return (
    <button
      onClick={onClick}
      className={cn(
        'relative flex flex-col items-center justify-center rounded-lg transition-all w-full aspect-square p-0.5 overflow-hidden',
        shiftColors[shiftType],
        today && 'ring-2 ring-primary ring-offset-1',
        hasVacation && 'ring-2 ring-destructive',
        'hover:opacity-80 active:scale-95'
      )}
    >
      {/* Primary Day number */}
      <span
        className={cn(
          'text-base font-bold leading-none',
          shiftTextColors[shiftType],
          today && 'text-primary'
        )}
      >
        {primaryDay}
      </span>

      {/* Secondary Day number */}
      <span className={cn('text-[9px] font-medium opacity-60 leading-none', shiftTextColors[shiftType])}>
        {secondaryDay}
      </span>

      {/* Shift label */}
      <span className={cn('text-[8px] font-medium opacity-50 leading-none', shiftTextColors[shiftType])}>
        {shiftLabelsShort[shiftType]}
      </span>

      {/* Multiple colored stripes — one per distinct event kind, side-by-side.
          When two events overlap (e.g., Eid + school break) BOTH colors show. */}
      {kinds.length > 0 && (
        <div className="absolute bottom-0 inset-x-0 h-1.5 flex">
          {kinds.map((k, i) => (
            <div
              key={k + i}
              className={cn('flex-1', COLOR_META[k].strip)}
              title={COLOR_META[k].arLabel}
            />
          ))}
        </div>
      )}

      {/* Overtime marker */}
      {overtimeHours != null && (
        <div
          className="absolute top-0.5 left-0.5 px-1 rounded bg-primary text-primary-foreground text-[8px] font-bold leading-tight"
          aria-label={L("عمل إضافي {0} ساعة", overtimeHours)}
        >
          +{overtimeHours}
        </div>
      )}

      {shortHours != null && shortHours > 0 && (
        <div
          className="absolute bottom-0.5 left-0.5 px-1 rounded bg-destructive text-destructive-foreground text-[8px] font-bold leading-tight"
          aria-label={L("ساعات ناقصة {0}", shortHours)}
        >
          −{shortHours}
        </div>
      )}

      {/* Today indicator */}
      {today && (
        <div className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-primary" />
      )}
    </button>
  );
}
