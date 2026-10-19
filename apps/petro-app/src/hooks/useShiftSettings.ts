import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ShiftGroup } from '@/types/shift';

interface ShiftSettings {
  offsets: Record<ShiftGroup, number>;
  startDate: string;
  loading: boolean;
}

const DEFAULT_OFFSETS: Record<ShiftGroup, number> = {
  'A': 0,
  'B': 14,
  'C': 7,
  'D': 21,
};

const DEFAULT_START_DATE = '2026-01-08';

export function useShiftSettings(): ShiftSettings {
  const [offsets, setOffsets] = useState<Record<ShiftGroup, number>>(DEFAULT_OFFSETS);
  const [startDate, setStartDate] = useState<string>(DEFAULT_START_DATE);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchSettings() {
      try {
        // Fetch shift offsets
        const { data: shiftData, error: shiftError } = await supabase
          .from('shift_settings')
          .select('*');

        if (shiftError) {
          console.error('Error fetching shift settings:', shiftError);
        } else if (shiftData && shiftData.length > 0) {
          const newOffsets: Record<ShiftGroup, number> = { ...DEFAULT_OFFSETS };
          shiftData.forEach((setting) => {
            const groupName = setting.group_name as ShiftGroup;
            if (groupName in newOffsets) {
              newOffsets[groupName] = setting.offset_days;
            }
          });
          setOffsets(newOffsets);
        }

        // Fetch start date from app_settings
        const { data: settingsData, error: settingsError } = await supabase
          .from('app_settings')
          .select('setting_value')
          .eq('setting_key', 'shift_start_date')
          .maybeSingle();

        if (settingsError) {
          console.error('Error fetching shift start date:', settingsError);
        } else if (settingsData?.setting_value) {
          // Parse the JSON value (stored as "2026-01-08")
          const rawValue = settingsData.setting_value;
          const dateValue = typeof rawValue === 'string' 
            ? rawValue.replace(/"/g, '')
            : String(rawValue);
          setStartDate(dateValue);
        }
      } catch (error) {
        console.error('Error in useShiftSettings:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchSettings();
  }, []);

  return { offsets, startDate, loading };
}
