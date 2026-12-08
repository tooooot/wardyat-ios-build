import { L, dfLocale } from '@/i18n/L';
import { CalendarEvent } from '@/types/shift';
import { format, parseISO, isBefore, startOfToday, differenceInDays } from 'date-fns';
import { Trash2, Calendar, Gift, Plane, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMemo } from 'react';
import { usePublicHolidays } from '@/hooks/usePublicHolidays';

interface EventsListProps {
  events: CalendarEvent[];
  onRemove: (id: string) => void;
}

const eventIcons: Record<CalendarEvent['type'], React.ReactNode> = {
  vacation: <Plane className="w-4 h-4" />,
  occasion: <Gift className="w-4 h-4" />,
  holiday: <Calendar className="w-4 h-4" />,
  salary: <Wallet className="w-4 h-4" />,
  school: <Calendar className="w-4 h-4" />,
  religious: <Calendar className="w-4 h-4" />,
  national: <Calendar className="w-4 h-4" />,
  citizen_account: <Wallet className="w-4 h-4" />,
};

// ألوان موحدة مع التقويم
const eventColors: Record<CalendarEvent['type'], string> = {
  vacation: 'bg-event-holiday/10 text-event-holiday border-event-holiday/30',
  occasion: 'bg-event-occasion/10 text-event-occasion border-event-occasion/30',
  holiday: 'bg-event-occasion/10 text-event-occasion border-event-occasion/30', // نفس لون occasion
  salary: 'bg-event-salary/10 text-event-salary border-event-salary/30',
  school: 'bg-event-occasion/10 text-event-occasion border-event-occasion/30',
  religious: 'bg-event-occasion/10 text-event-occasion border-event-occasion/30',
  national: 'bg-event-occasion/10 text-event-occasion border-event-occasion/30',
  citizen_account: 'bg-event-salary/10 text-event-salary border-event-salary/30',
};

interface GroupedHoliday {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  type: CalendarEvent['type'];
}

export function EventsList({ events, onRemove }: EventsListProps) {
  const today = startOfToday();
  const { holidayEvents } = usePublicHolidays();
  
  // تجميع الإجازات الرسمية بذكاء - عرض نطاق التاريخ بدلاً من أيام منفردة
  const groupedHolidays = useMemo(() => {
    const holidayMap = new Map<string, GroupedHoliday>();
    
    holidayEvents.forEach(event => {
      const existing = holidayMap.get(event.title);
      if (existing) {
        // تحديث نطاق التاريخ
        if (event.date < existing.startDate) {
          existing.startDate = event.date;
        }
        if (event.date > existing.endDate) {
          existing.endDate = event.date;
        }
        existing.daysCount = differenceInDays(parseISO(existing.endDate), parseISO(existing.startDate)) + 1;
      } else {
        holidayMap.set(event.title, {
          id: `grouped-${event.title}`,
          title: event.title,
          startDate: event.date,
          endDate: event.date,
          daysCount: 1,
          type: event.type,
        });
      }
    });
    
    return Array.from(holidayMap.values());
  }, [holidayEvents]);
  
  // Sort and filter upcoming holidays
  const upcomingHolidays = groupedHolidays
    .filter(h => !isBefore(parseISO(h.endDate), today))
    .sort((a, b) => parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime());
  
  // Sort user events by date, upcoming first
  const upcomingUserEvents = [...events]
    .filter(e => !isBefore(parseISO(e.date), today))
    .sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime());

  const hasEvents = upcomingHolidays.length > 0 || upcomingUserEvents.length > 0;

  if (!hasEvents) {
    return (
      <div className="glass-card rounded-2xl p-4 animate-fade-in">
        <h3 className="text-sm font-semibold text-muted-foreground mb-3">{L("الأحداث القادمة")}</h3>
        <p className="text-center text-muted-foreground py-4">{L("لا توجد أحداث قادمة")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* الإجازات الرسمية */}
      {upcomingHolidays.length > 0 && (
        <div className="glass-card rounded-2xl p-4">
          <h3 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            {L("الإجازات الرسمية")}
            <span className="text-[10px] bg-primary/20 text-primary px-1.5 py-0.5 rounded-full">
              {L("من الإدارة")}
            </span>
          </h3>
          <div className="space-y-2">
            {upcomingHolidays.slice(0, 5).map((holiday) => (
              <div
                key={holiday.id}
                className={cn(
                  'flex items-center gap-3 p-3 rounded-xl border',
                  eventColors.holiday
                )}
              >
                <div className="shrink-0">{eventIcons.holiday}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{holiday.title}</p>
                  <p className="text-xs opacity-75">
                    {holiday.daysCount === 1 ? (
                      format(parseISO(holiday.startDate), 'EEEE، d MMMM', { locale: dfLocale })
                    ) : (
                      <>
                        {format(parseISO(holiday.startDate), 'd MMMM', { locale: dfLocale })}
                        {' - '}
                        {format(parseISO(holiday.endDate), 'd MMMM', { locale: dfLocale })}
                        <span className="ms-1 text-primary font-medium">({holiday.daysCount}{' '}{L("يوم)")}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* أحداث المستخدم الشخصية */}
      {upcomingUserEvents.length > 0 && (
        <div className="glass-card rounded-2xl p-4">
          <h3 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
            <Gift className="w-4 h-4" />
            {L("أحداثي الشخصية")}
          </h3>
          <div className="space-y-2">
            {upcomingUserEvents.slice(0, 10).map((event) => (
              <div
                key={event.id}
                className={cn(
                  'flex items-center gap-3 p-3 rounded-xl border',
                  eventColors[event.type]
                )}
              >
                <div className="shrink-0">{eventIcons[event.type]}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{event.title}</p>
                  <p className="text-xs opacity-75">
                    {format(parseISO(event.date), 'EEEE، d MMMM', { locale: dfLocale })}
                  </p>
                </div>
                <button
                  onClick={() => onRemove(event.id)}
                  className="p-1.5 rounded-lg hover:bg-current/10 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ملاحظة توضيحية */}
      <p className="text-xs text-muted-foreground text-center px-4">
        {L("الإجازات الرسمية تُدار من قبل الإدارة وتظهر تلقائياً للجميع")}
      </p>
    </div>
  );
}
