import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { CalendarEvent } from '@/types/shift';
import { format, eachDayOfInterval, parseISO } from 'date-fns';

interface PublicHoliday {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  type: string;
  is_active: boolean;
  note?: string | null;
}

export function usePublicHolidays() {
  const [holidays, setHolidays] = useState<PublicHoliday[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchHolidays = useCallback(async () => {
    setIsLoading(true);
    const { data, error } = await supabase
      .from('public_holidays')
      .select('*')
      .eq('is_active', true)
      .order('start_date', { ascending: true });

    if (error) {
      console.error('Error fetching holidays:', error);
    } else {
      setHolidays(data || []);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchHolidays();

    // Subscribe to realtime updates
    const channel = supabase
      .channel('public-holidays-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'public_holidays'
        },
        () => {
          fetchHolidays();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchHolidays]);

  // Helper to map database holiday to filter ID
  const getHolidayFilterId = (holiday: PublicHoliday): string => {
    // Check type first for explicit mappings
    if (holiday.type === 'citizen_account') return 'citizen_account';
    if (holiday.type === 'school') return 'school';
    if (holiday.type === 'ramadan') return 'ramadan';
    if (holiday.type === 'eid_fitr') return 'eid_fitr';
    if (holiday.type === 'eid_adha') return 'eid_adha';
    if (holiday.type === 'founding_day') return 'founding_day';
    if (holiday.type === 'national_day') return 'national_day';
    
    // Fallback to title matching
    const title = holiday.title.toLowerCase();
    if (title.includes('حساب المواطن')) return 'citizen_account';
    if (title.includes('رمضان')) return 'ramadan';
    if (title.includes('عيد الفطر')) return 'eid_fitr';
    if (title.includes('عيد الأضحى')) return 'eid_adha';
    if (title.includes('يوم الوطني') || title.includes('اليوم الوطني')) return 'national_day';
    if (title.includes('تأسيس')) return 'founding_day';
    return 'other';
  };

  // Calendar events — one PER DAY of each holiday (so Calendar can color each cell)
  const holidayEvents: (CalendarEvent & { filterId: string })[] = holidays.flatMap((holiday) => {
    try {
      const startDate = parseISO(holiday.start_date);
      const endDate = parseISO(holiday.end_date);
      const days = eachDayOfInterval({ start: startDate, end: endDate });
      const filterId = getHolidayFilterId(holiday);
      const evType = (holiday.type === 'national' || holiday.type === 'religious' || holiday.type === 'eid' || holiday.type === 'ramadan')
        ? 'holiday' as const
        : (holiday.type as any) ?? 'occasion';

      return days.map((day, dayIndex) => ({
        id: `db-holiday-${holiday.id}-${dayIndex}`,
        title: holiday.title,
        date: format(day, 'yyyy-MM-dd'),
        endDate: format(day, 'yyyy-MM-dd'), // single-day cell for Calendar
        type: evType,
        filterId,
      }));
    } catch {
      return [];
    }
  });

  /**
   * Summary events — ONE entry per holiday (not per day). Used by Countdowns
   * so multi-day events show as start + end rows, not 6 separate days.
   */
  const holidaySummaries: (CalendarEvent & { filterId: string })[] = holidays.flatMap((holiday) => {
    try {
      const filterId = getHolidayFilterId(holiday);
      const evType = (holiday.type === 'national' || holiday.type === 'religious' || holiday.type === 'eid' || holiday.type === 'ramadan')
        ? 'holiday' as const
        : (holiday.type as any) ?? 'occasion';
      return [{
        id: `db-holiday-summary-${holiday.id}`,
        title: holiday.title,
        date: holiday.start_date,
        endDate: holiday.end_date,
        type: evType,
        description: holiday.note ?? undefined,
        filterId,
      }];
    } catch {
      return [];
    }
  });

  return {
    holidays,
    holidayEvents,
    holidaySummaries,
    isLoading,
    refetch: fetchHolidays,
  };
}
