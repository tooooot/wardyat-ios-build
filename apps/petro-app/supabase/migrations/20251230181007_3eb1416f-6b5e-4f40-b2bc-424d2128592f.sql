-- Create shift_settings table for controlling shift offsets
CREATE TABLE public.shift_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_name text NOT NULL UNIQUE CHECK (group_name IN ('A', 'B', 'C', 'D')),
  offset_days integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.shift_settings ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read shift settings
CREATE POLICY "Anyone can read shift settings"
ON public.shift_settings
FOR SELECT
USING (true);

-- Insert default values based on current schedule
INSERT INTO public.shift_settings (group_name, offset_days) VALUES
  ('A', 0),
  ('B', 14),
  ('C', 7),
  ('D', 21);

-- Add shift_start_date to app_settings if not exists
INSERT INTO public.app_settings (setting_key, setting_value)
VALUES ('shift_start_date', '"2026-01-08"')
ON CONFLICT (setting_key) DO NOTHING;