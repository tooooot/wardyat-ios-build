-- Create app_settings table for general settings
CREATE TABLE public.app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key text UNIQUE NOT NULL,
  setting_value jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read settings
CREATE POLICY "Anyone can read settings"
ON public.app_settings
FOR SELECT
USING (true);

-- Create salary_dates table for monthly salary days
CREATE TABLE public.salary_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month integer NOT NULL CHECK (month >= 1 AND month <= 12),
  day integer NOT NULL CHECK (day >= 1 AND day <= 31),
  updated_at timestamp with time zone DEFAULT now(),
  UNIQUE(month)
);

-- Enable RLS
ALTER TABLE public.salary_dates ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read salary dates
CREATE POLICY "Anyone can read salary dates"
ON public.salary_dates
FOR SELECT
USING (true);

-- Create public_holidays table
CREATE TABLE public.public_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  type text NOT NULL DEFAULT 'national',
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.public_holidays ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read holidays
CREATE POLICY "Anyone can read public holidays"
ON public.public_holidays
FOR SELECT
USING (is_active = true);

-- Create banned_words table for chat filtering
CREATE TABLE public.banned_words (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  word text UNIQUE NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.banned_words ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read banned words (for filtering)
CREATE POLICY "Anyone can read banned words"
ON public.banned_words
FOR SELECT
USING (true);

-- Insert default salary dates (day 27 for all months as default)
INSERT INTO public.salary_dates (month, day) VALUES
(1, 27), (2, 27), (3, 27), (4, 27), (5, 27), (6, 27),
(7, 27), (8, 27), (9, 27), (10, 27), (11, 27), (12, 27);

-- Insert default settings
INSERT INTO public.app_settings (setting_key, setting_value) VALUES
('admin_password', '"admin123"'),
('chat_enabled', 'true');