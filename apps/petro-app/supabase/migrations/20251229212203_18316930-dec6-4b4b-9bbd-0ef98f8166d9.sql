
-- Create table for football fields
CREATE TABLE public.football_fields (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Insert the two fields
INSERT INTO public.football_fields (name) VALUES ('ملعب السكن'), ('ملعب الحديقة');

-- Create table for user registrations
CREATE TABLE public.football_registrations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT NOT NULL,
  field_id UUID NOT NULL REFERENCES public.football_fields(id) ON DELETE CASCADE,
  shift_type TEXT NOT NULL CHECK (shift_type IN ('morning', 'afternoon', 'night')),
  player_name TEXT DEFAULT 'لاعب',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(device_id, field_id, shift_type)
);

-- Create table for football gatherings
CREATE TABLE public.football_gatherings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  field_id UUID NOT NULL REFERENCES public.football_fields(id) ON DELETE CASCADE,
  shift_type TEXT NOT NULL CHECK (shift_type IN ('morning', 'afternoon', 'night')),
  gathering_time TIMESTAMP WITH TIME ZONE NOT NULL,
  created_by TEXT DEFAULT 'مجهول',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'completed')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.football_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.football_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.football_gatherings ENABLE ROW LEVEL SECURITY;

-- Policies for football_fields (read only for everyone)
CREATE POLICY "Anyone can read fields" ON public.football_fields FOR SELECT USING (true);

-- Policies for football_registrations
CREATE POLICY "Anyone can read registrations" ON public.football_registrations FOR SELECT USING (true);
CREATE POLICY "Anyone can insert registrations" ON public.football_registrations FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can delete their registrations" ON public.football_registrations FOR DELETE USING (true);

-- Policies for football_gatherings
CREATE POLICY "Anyone can read gatherings" ON public.football_gatherings FOR SELECT USING (true);
CREATE POLICY "Anyone can create gatherings" ON public.football_gatherings FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update gatherings" ON public.football_gatherings FOR UPDATE USING (true);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.football_gatherings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.football_registrations;
