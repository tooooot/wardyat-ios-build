-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية. المرحلة 4 من PLAN_FOOTBALL_V3.md (صفحة الإدارة الموحّدة)

-- حظر لاعب من الكورة: لا يظهر في المتاحين ولا يستطيع الاشتراك
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS football_banned boolean NOT NULL DEFAULT false;

DROP POLICY IF EXISTS "fsub own insert" ON public.football_subscriptions;
CREATE POLICY "fsub own insert" ON public.football_subscriptions FOR INSERT TO authenticated
  WITH CHECK (device_id = auth.uid()::text
              AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.football_banned));

-- المتاحون: يستثني المحظورين
CREATE OR REPLACE FUNCTION public.football_free_players(p_field_id uuid, p_at timestamptz DEFAULT now(), p_group text DEFAULT NULL)
RETURNS TABLE(user_id uuid, display_name text, shift_type text, hours smallint, has_push boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  lt timestamp := p_at AT TIME ZONE 'Asia/Riyadh';
  h numeric := extract(hour FROM lt) + extract(minute FROM lt) / 60.0;
  rules jsonb;
  need_housing boolean;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_scope(p_field_id, p_group) THEN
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
    AND (p_group IS NULL OR p.shift_group = p_group)
    AND NOT p.football_banned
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


-- قائمة اللاعبين للمدير فقط
CREATE OR REPLACE FUNCTION public.admin_players()
RETURNS TABLE(user_id uuid, display_name text, email text, provider text, shift_group text, lives_in_housing boolean,
              banned boolean, has_push boolean, field_ids uuid[], last_active timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
    SELECT p.id, p.display_name, u.email::text, p.provider, p.shift_group, p.lives_in_housing, p.football_banned,
           EXISTS (SELECT 1 FROM public.push_tokens t WHERE t.user_id = p.id),
           coalesce((SELECT array_agg(s.field_id) FROM public.football_subscriptions s WHERE s.device_id = p.id::text AND s.is_active), '{}'::uuid[]),
           p.updated_at
    FROM public.profiles p JOIN auth.users u ON u.id = p.id
    ORDER BY p.created_at DESC;
END; $$;

-- حظر/رفع حظر لاعب (الحظر يمسح اشتراكاته ورموز تنبيهاته)
CREATE OR REPLACE FUNCTION public.admin_set_banned(_uid uuid, _banned boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF _uid = auth.uid() THEN RAISE EXCEPTION 'cannot ban self'; END IF;
  UPDATE public.profiles SET football_banned = _banned WHERE id = _uid;
  IF _banned THEN
    DELETE FROM public.football_subscriptions WHERE device_id = _uid::text;
    DELETE FROM public.push_tokens WHERE user_id = _uid;
  END IF;
END; $$;

-- نتائج تجمّع: المنضمّون (تسجيلات الملعب بعد إنشاء التجمّع) وحالات الوصول
CREATE OR REPLACE FUNCTION public.admin_gathering_results(_gid uuid)
RETURNS TABLE(player_name text, kind text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.football_gatherings;
BEGIN
  g := (SELECT x FROM public.football_gatherings x WHERE x.id = _gid);
  IF g.id IS NULL THEN RETURN; END IF;
  IF NOT public.can_manage_scope(g.field_id, g.shift_group) THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
    SELECT coalesce(r.player_name, 'لاعب'), 'joined'::text FROM public.football_registrations r
     WHERE r.field_id = g.field_id AND r.shift_type = g.shift_type AND r.created_at >= g.created_at
    UNION ALL
    SELECT coalesce(a.player_name, 'لاعب'), a.status FROM public.football_arrivals a WHERE a.gathering_id = g.id;
END; $$;

REVOKE ALL ON FUNCTION public.admin_players, public.admin_set_banned, public.admin_gathering_results FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_players, public.admin_set_banned, public.admin_gathering_results TO authenticated;
