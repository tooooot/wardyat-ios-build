-- ⚠️ للقاعدة الجديدة فقط. إضافة فقط. محرك «من متاح الآن للكورة» + رموز الإشعارات.
ALTER TABLE public.football_fields ADD COLUMN IF NOT EXISTS requires_housing boolean NOT NULL DEFAULT false;
UPDATE public.football_fields SET requires_housing = true WHERE name LIKE '%السكن%';

-- نوافذ الفراغ (ساعات من اليوم بتوقيت الرياض، [من، إلى)) يعدّلها المدير؛ غيابها = الافتراضي في الدالة
CREATE TABLE IF NOT EXISTS public.football_rules (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.football_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "frules read" ON public.football_rules FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "frules admin write" ON public.football_rules FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));
INSERT INTO public.football_rules (id, rules) VALUES ('default', '{}'::jsonb) ON CONFLICT DO NOTHING;

-- رموز FCM لكل جهاز (يسجّلها التطبيق بعد الدخول)
CREATE TABLE IF NOT EXISTS public.push_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('android','ios')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON public.push_tokens (user_id);
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tokens own all" ON public.push_tokens FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- المتاحون للعب في ملعب عند وقت معيّن: جدولهم الفعلي اليوم، مشتركون في الملعب، وسكن الشركة إن كان الملعب له
CREATE OR REPLACE FUNCTION public.football_free_players(p_field_id uuid, p_at timestamptz DEFAULT now())
RETURNS TABLE(user_id uuid, display_name text, shift_type text, hours smallint, has_push boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  lt timestamp := p_at AT TIME ZONE 'Asia/Riyadh';
  h numeric := extract(hour FROM lt) + extract(minute FROM lt) / 60.0;
  rules jsonb;
  need_housing boolean;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (public.has_role('admin') OR public.is_captain_of(p_field_id)) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  rules := '{"morning8":[17,22],"afternoon8":[8,13],"night8":[15,20],"off":[15,24],"day12":[19.5,22.5],"night12":[13,16]}'::jsonb
           || coalesce((SELECT fr.rules FROM football_rules fr WHERE fr.id = 'default'), '{}'::jsonb);
  SELECT f.requires_housing INTO need_housing FROM football_fields f WHERE f.id = p_field_id;
  RETURN QUERY
  SELECT s.user_id, p.display_name, s.shift_type, s.hours,
         EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = s.user_id)
  FROM schedule_days s
  JOIN profiles p ON p.id = s.user_id
  JOIN football_subscriptions sub ON sub.device_id = s.user_id::text AND sub.field_id = p_field_id AND sub.is_active
  WHERE s.day = lt::date
    AND (NOT coalesce(need_housing, false) OR p.lives_in_housing)
    AND h >= (rules -> (CASE
                WHEN s.shift_type = 'off' THEN 'off'
                WHEN s.hours = 12 AND s.shift_type = 'night' THEN 'night12'
                WHEN s.hours = 12 THEN 'day12'
                ELSE s.shift_type || '8' END) ->> 0)::numeric
    AND h <  (rules -> (CASE
                WHEN s.shift_type = 'off' THEN 'off'
                WHEN s.hours = 12 AND s.shift_type = 'night' THEN 'night12'
                WHEN s.hours = 12 THEN 'day12'
                ELSE s.shift_type || '8' END) ->> 1)::numeric;
END $$;
REVOKE ALL ON FUNCTION public.football_free_players(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.football_free_players(uuid, timestamptz) TO authenticated, service_role;
