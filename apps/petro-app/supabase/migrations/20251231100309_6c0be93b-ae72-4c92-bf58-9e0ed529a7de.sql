-- Create table for scheduled football notifications
CREATE TABLE public.scheduled_football_notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  field_id UUID REFERENCES public.football_fields(id) ON DELETE CASCADE NOT NULL,
  target_shift TEXT NOT NULL CHECK (target_shift IN ('A', 'B', 'C', 'D', 'OFF')),
  play_time TIME WITHOUT TIME ZONE NOT NULL DEFAULT '16:00:00',
  scheduled_date DATE NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'every_2_days' CHECK (frequency IN ('daily', 'every_2_days', 'every_3_days', 'weekly')),
  notification_message TEXT DEFAULT 'تجمع الكورة اليوم! 🏃⚽',
  is_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.scheduled_football_notifications ENABLE ROW LEVEL SECURITY;

-- Create policy for reading
CREATE POLICY "Anyone can read scheduled notifications"
ON public.scheduled_football_notifications
FOR SELECT
USING (true);

-- Add to realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.scheduled_football_notifications;