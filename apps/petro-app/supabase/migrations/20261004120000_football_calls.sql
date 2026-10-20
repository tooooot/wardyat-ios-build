-- نداء التجمّع: الكابتن يرسل نداءً عاجلاً، واللاعبون يردّون (في الطريق / وصلت / ما أقدر)
CREATE TABLE public.football_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gathering_id UUID NOT NULL REFERENCES public.football_gatherings(id) ON DELETE CASCADE,
  captain_device_id TEXT NOT NULL,
  captain_name TEXT,
  message TEXT,
  kind TEXT NOT NULL DEFAULT 'call' CHECK (kind IN ('call', 'reminder')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.football_arrivals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gathering_id UUID NOT NULL REFERENCES public.football_gatherings(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  player_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('coming', 'arrived', 'cant')),
  eta_minutes INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (gathering_id, device_id)
);

ALTER TABLE public.football_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.football_arrivals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read calls" ON public.football_calls FOR SELECT USING (true);
CREATE POLICY "Anyone can create calls" ON public.football_calls FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read arrivals" ON public.football_arrivals FOR SELECT USING (true);
CREATE POLICY "Anyone can insert arrivals" ON public.football_arrivals FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update arrivals" ON public.football_arrivals FOR UPDATE USING (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.football_calls;
ALTER PUBLICATION supabase_realtime ADD TABLE public.football_arrivals;
