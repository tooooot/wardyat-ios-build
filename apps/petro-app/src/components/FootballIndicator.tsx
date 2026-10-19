import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface FootballIndicatorProps {
  selectedGroup: string;
  onClick: () => void;
}

export function FootballIndicator({ selectedGroup, onClick }: FootballIndicatorProps) {
  const [hasActiveGathering, setHasActiveGathering] = useState(false);
  const [playerCount, setPlayerCount] = useState(0);

  useEffect(() => {
    checkActiveGathering();

    // Subscribe to realtime updates
    const gatheringsChannel = supabase
      .channel('football-indicator-gatherings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_gatherings' }, () => {
        checkActiveGathering();
      })
      .subscribe();

    const registrationsChannel = supabase
      .channel('football-indicator-registrations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'football_registrations' }, () => {
        checkActiveGathering();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(gatheringsChannel);
      supabase.removeChannel(registrationsChannel);
    };
  }, [selectedGroup]);

  async function checkActiveGathering() {
    try {
      // Get active gatherings within 2-hour window
      const now = new Date();
      const { data: gatherings } = await supabase
        .from('football_gatherings')
        .select('*')
        .eq('status', 'active')
        .eq('is_full', false)
        .gte('gathering_time', now.toISOString()); // Only future gatherings

      if (!gatherings || gatherings.length === 0) {
        setHasActiveGathering(false);
        return;
      }
      
      // Filter to only show gatherings within 2-hour window
      const validGatherings = gatherings.filter(g => {
        const sg = (g as { shift_group?: string | null }).shift_group;
        if (sg && sg !== selectedGroup) return false;
        const playTime = new Date(g.gathering_time);
        const twoHoursBefore = new Date(playTime.getTime() - 2 * 60 * 60 * 1000);
        return now >= twoHoursBefore && now < playTime;
      });
      
      if (validGatherings.length === 0) {
        setHasActiveGathering(false);
        return;
      }

      // Check if any gathering matches user's shift (OFF means available)
      const matchingGathering = validGatherings.find(g => {
        const targetShifts = g.shift_type?.split(',').map((s: string) => s.trim()) || [];
        // OFF means player is off-duty, so they should see gatherings for their shift group
        return targetShifts.includes(selectedGroup) || targetShifts.includes('OFF');
      });

      if (matchingGathering) {
        setHasActiveGathering(true);
        
        // Get player count for this gathering
        const { count } = await supabase
          .from('football_registrations')
          .select('*', { count: 'exact', head: true })
          .eq('field_id', matchingGathering.field_id);
        
        setPlayerCount(count || 0);
      } else {
        setHasActiveGathering(false);
      }
    } catch (error) {
      console.error('Error checking active gathering:', error);
    }
  }

  if (!hasActiveGathering) return null;

  return (
    <button
      onClick={onClick}
      className={cn(
        "relative p-2 rounded-lg hover:bg-white/10 transition-all",
        "animate-bounce"
      )}
      title="تجمع كورة نشط!"
    >
      <span className="text-xl">⚽</span>
      
      {/* Blinking green dot */}
      <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
      </span>
      
      {/* Player count badge */}
      {playerCount > 0 && (
        <span className="absolute -bottom-1 -left-1 min-w-[18px] h-[18px] bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center px-1">
          {playerCount}
        </span>
      )}
    </button>
  );
}
