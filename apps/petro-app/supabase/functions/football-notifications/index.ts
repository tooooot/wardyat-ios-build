import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface FootballSettings {
  id: string;
  field_id: string;
  play_time: string;
  reminder_minutes: number;
  is_active: boolean;
}

interface FootballField {
  id: string;
  name: string;
  location: string | null;
}

interface Subscription {
  id: string;
  device_id: string;
  player_name: string | null;
  field_id: string | null;
  shift_group: string;
  is_active: boolean;
}

// Shift pattern: A, A, B, B, C, C, D, D (8-day cycle)
const SHIFT_PATTERN = ['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D'];

function getCurrentShift(referenceDate: Date = new Date('2024-01-01')): string {
  const today = new Date();
  const diffTime = Math.abs(today.getTime() - referenceDate.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const patternIndex = diffDays % 8;
  return SHIFT_PATTERN[patternIndex];
}

function getShiftsNotWorking(currentShift: string): string[] {
  // Morning shifts: A, C | Evening/Night shifts: B, D
  // If current shift is morning (A or C), evening/night shifts are off
  if (currentShift === 'A' || currentShift === 'C') {
    return ['B', 'D'];
  }
  // If current shift is evening/night (B or D), morning shifts are off
  return ['A', 'C'];
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    console.log('Football notifications check started...');

    // Get current time in Saudi Arabia timezone (UTC+3)
    const now = new Date();
    const saudiTime = new Date(now.getTime() + (3 * 60 * 60 * 1000));
    const currentHour = saudiTime.getUTCHours();
    const currentMinutes = saudiTime.getUTCMinutes();
    console.log(`Current Saudi time: ${currentHour}:${currentMinutes}`);

    // Fetch all active football settings with their fields
    const { data: settings, error: settingsError } = await supabase
      .from('football_settings')
      .select('*, football_fields(*)')
      .eq('is_active', true);

    if (settingsError) {
      console.error('Error fetching settings:', settingsError);
      throw settingsError;
    }

    if (!settings || settings.length === 0) {
      console.log('No active football settings found');
      return new Response(
        JSON.stringify({ message: 'No active settings' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get the current working shift and determine who's off
    const currentShift = getCurrentShift();
    const shiftsNotWorking = getShiftsNotWorking(currentShift);
    console.log(`Current shift: ${currentShift}, Shifts not working: ${shiftsNotWorking.join(', ')}`);

    const notificationsSent: string[] = [];

    for (const setting of settings) {
      const field = setting.football_fields as FootballField;
      if (!field) continue;

      // Parse play time
      const [playHour, playMinute] = setting.play_time.split(':').map(Number);
      
      // Calculate reminder time
      const playTimeInMinutes = playHour * 60 + playMinute;
      const currentTimeInMinutes = currentHour * 60 + currentMinutes;
      const reminderTimeInMinutes = playTimeInMinutes - setting.reminder_minutes;
      
      // Check if we're within the reminder window (within 5 minutes of reminder time)
      const timeDiff = currentTimeInMinutes - reminderTimeInMinutes;
      console.log(`Field ${field.name}: Play time ${setting.play_time}, Reminder ${setting.reminder_minutes}min before, Time diff: ${timeDiff}min`);

      if (timeDiff >= 0 && timeDiff <= 5) {
        console.log(`Sending reminders for field: ${field.name}`);

        // Get subscriptions for this field from players who are NOT working
        const { data: subscriptions, error: subError } = await supabase
          .from('football_subscriptions')
          .select('*')
          .eq('field_id', field.id)
          .eq('is_active', true)
          .in('shift_group', shiftsNotWorking);

        if (subError) {
          console.error('Error fetching subscriptions:', subError);
          continue;
        }

        if (subscriptions && subscriptions.length > 0) {
          // Create a gathering - play_time is the actual play time
          const playDateTime = new Date(saudiTime);
          playDateTime.setUTCHours(playHour, playMinute, 0, 0);

          // The gathering is created 2 hours before play time (reminder_minutes)
          // and expires when the play time starts
          const expiresAt = new Date(playDateTime); // Expires when play starts

          // Check if gathering already exists for today
          const todayStart = new Date(saudiTime);
          todayStart.setUTCHours(0, 0, 0, 0);
          const todayEnd = new Date(saudiTime);
          todayEnd.setUTCHours(23, 59, 59, 999);

          const { data: existingGathering } = await supabase
            .from('football_gatherings')
            .select('id')
            .eq('field_id', field.id)
            .gte('gathering_time', todayStart.toISOString())
            .lte('gathering_time', todayEnd.toISOString())
            .single();

          if (!existingGathering) {
            // Create new gathering
            await supabase.from('football_gatherings').insert({
              field_id: field.id,
              gathering_time: playDateTime.toISOString(), // This is the actual play time
              shift_type: shiftsNotWorking.join(','),
              created_by: 'النظام التلقائي',
              expires_at: expiresAt.toISOString(), // Expires when play starts
              status: 'active',
            });
            console.log(`Created gathering for field: ${field.name}, play time: ${setting.play_time}, expires at play time`);

            // Send push notification to subscribers
            const notificationPayload = {
              title: `⚽ تجمع كورة - ${field.name}`,
              body: `موعد اللعب الساعة ${setting.play_time} 🏃`,
              icon: '/icons/icon-192x192.png',
              badge: '/icons/icon-96x96.png',
              data: {
                type: 'football_gathering',
                fieldId: field.id,
                fieldName: field.name,
                playTime: setting.play_time,
                url: '/football'
              },
              targetShifts: shiftsNotWorking,
              fieldId: field.id
            };

            // Call the send-push-notification function
            try {
              const pushResponse = await fetch(
                `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push-notification`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`
                  },
                  body: JSON.stringify(notificationPayload)
                }
              );
              const pushResult = await pushResponse.json();
              console.log(`Push notification result for ${field.name}:`, pushResult);
            } catch (pushError) {
              console.error(`Error sending push notification for ${field.name}:`, pushError);
            }
          }

          notificationsSent.push(`${field.name}: ${subscriptions.length} subscribed players notified`);
          console.log(`Would notify ${subscriptions.length} players for field ${field.name}`);
        }
      }
    }

    const result = {
      success: true,
      message: 'Notification check completed',
      currentShift,
      shiftsNotWorking,
      notificationsSent,
      timestamp: saudiTime.toISOString(),
    };

    console.log('Football notifications check completed:', result);
    return new Response(
      JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Football notifications error:', errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
