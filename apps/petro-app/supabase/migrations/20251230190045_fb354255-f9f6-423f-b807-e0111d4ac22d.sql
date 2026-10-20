-- Add location column to football_fields
ALTER TABLE public.football_fields ADD COLUMN IF NOT EXISTS location text;

-- Create football_settings table for admin-configurable play times
CREATE TABLE IF NOT EXISTS public.football_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  field_id UUID REFERENCES public.football_fields(id) ON DELETE CASCADE,
  play_time time NOT NULL DEFAULT '16:00:00',
  reminder_minutes integer NOT NULL DEFAULT 120,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Create football_subscriptions table for user subscriptions
CREATE TABLE IF NOT EXISTS public.football_subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id text NOT NULL,
  player_name text DEFAULT 'لاعب',
  field_id UUID REFERENCES public.football_fields(id) ON DELETE CASCADE,
  shift_group text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(device_id, field_id)
);

-- Add expires_at to football_gatherings
ALTER TABLE public.football_gatherings ADD COLUMN IF NOT EXISTS expires_at timestamp with time zone;

-- Enable RLS on new tables
ALTER TABLE public.football_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.football_subscriptions ENABLE ROW LEVEL SECURITY;

-- RLS for football_settings (anyone can read)
CREATE POLICY "Anyone can read football settings" ON public.football_settings
FOR SELECT USING (true);

-- RLS for football_subscriptions
CREATE POLICY "Anyone can read subscriptions" ON public.football_subscriptions
FOR SELECT USING (true);

CREATE POLICY "Anyone can insert subscriptions" ON public.football_subscriptions
FOR INSERT WITH CHECK (true);

CREATE POLICY "Anyone can update their subscriptions" ON public.football_subscriptions
FOR UPDATE USING (true);

CREATE POLICY "Anyone can delete their subscriptions" ON public.football_subscriptions
FOR DELETE USING (true);

-- Allow inserting and deleting fields (for admin via edge function)
CREATE POLICY "Anyone can insert fields" ON public.football_fields
FOR INSERT WITH CHECK (true);

CREATE POLICY "Anyone can delete fields" ON public.football_fields
FOR DELETE USING (true);

-- Enable realtime for subscriptions and gatherings
ALTER PUBLICATION supabase_realtime ADD TABLE public.football_subscriptions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.football_settings;