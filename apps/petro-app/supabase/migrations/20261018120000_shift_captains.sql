-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية بالكامل.
-- كابتن لكل وردية (مجموعة A–D) + كابتن رئيسي يصرّح لكباتن الورديات ضمن ملاعبه. اقرأ PLAN_FOOTBALL_V3.md.

-- 1) نطاق الدور: shift_group = NULL يعني كل المجموعات
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS shift_group text CHECK (shift_group IN ('A','B','C','D'));
ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_role_field_id_key;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_scope_key UNIQUE NULLS NOT DISTINCT (user_id, role, field_id, shift_group);

-- 2) التجمّع يستهدف مجموعة (NULL = كل المجموعات)
ALTER TABLE public.football_gatherings ADD COLUMN IF NOT EXISTS shift_group text CHECK (shift_group IN ('A','B','C','D'));

-- 3) الدعوات: النوع والمجموعة
ALTER TABLE public.captain_invites ADD COLUMN IF NOT EXISTS shift_group text CHECK (shift_group IN ('A','B','C','D'));
ALTER TABLE public.captain_invites ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'captain' CHECK (kind IN ('captain','lead_captain'));
ALTER TABLE public.captain_invites ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.captain_invites DROP CONSTRAINT IF EXISTS captain_invites_pkey;
ALTER TABLE public.captain_invites ADD PRIMARY KEY (id);
CREATE UNIQUE INDEX IF NOT EXISTS captain_invites_scope_idx ON public.captain_invites (email, field_id, kind, coalesce(shift_group, ''));

-- 4) دوال النطاق
-- هل يملك المستخدم الحالي إدارة تجمّع (ملعب + مجموعة)؟ المدير، أو كابتن/رئيسي نطاقه يشمل الملعب والمجموعة
CREATE OR REPLACE FUNCTION public.can_manage_scope(_field_id uuid, _group text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = auth.uid()
      AND (r.role = 'admin'
           OR (r.role IN ('captain','lead_captain')
               AND (r.field_id IS NULL OR r.field_id = _field_id)
               AND (r.shift_group IS NULL OR r.shift_group = _group)))
  );
$$;

-- هل المستخدم مدير أو كابتن رئيسي على هذا الملعب (يحق له تعيين كباتن ورديات)؟
CREATE OR REPLACE FUNCTION public.is_lead_of(_field_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = auth.uid()
      AND (r.role = 'admin' OR (r.role = 'lead_captain' AND (r.field_id IS NULL OR r.field_id = _field_id)))
  );
$$;

CREATE OR REPLACE FUNCTION public.is_captain_of_gathering(_gathering_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.can_manage_scope(g.field_id, g.shift_group) FROM public.football_gatherings g WHERE g.id = _gathering_id;
$$;

-- 5) سياسات التجمّعات تراعي المجموعة
DROP POLICY IF EXISTS "gatherings captain insert" ON public.football_gatherings;
DROP POLICY IF EXISTS "gatherings captain update" ON public.football_gatherings;
CREATE POLICY "gatherings captain insert" ON public.football_gatherings FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_scope(field_id, shift_group));
CREATE POLICY "gatherings captain update" ON public.football_gatherings FOR UPDATE TO authenticated
  USING (public.can_manage_scope(field_id, shift_group)) WITH CHECK (public.can_manage_scope(field_id, shift_group));

-- 6) المتاحون: يُفلتر بالمجموعة، والكابتن المقيَّد لا يستطيع استدعاء غير نطاقه
DROP FUNCTION IF EXISTS public.football_free_players(uuid, timestamptz);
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
REVOKE ALL ON FUNCTION public.football_free_players(uuid, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.football_free_players(uuid, timestamptz, text) TO authenticated, service_role;

-- 7) تطبيق الدعوات عند أول دخول موثَّق (يحترم النوع والمجموعة)
CREATE OR REPLACE FUNCTION public.apply_captain_invites() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role, field_id, shift_group)
      SELECT NEW.id, i.kind::public.app_role, i.field_id, i.shift_group
      FROM public.captain_invites i WHERE i.email = lower(NEW.email)
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;

-- 8) تعيين كابتن وردية: المدير أو الكابتن الرئيسي (ضمن ملاعبه فقط). _group NULL = كل المجموعات
CREATE OR REPLACE FUNCTION public.grant_shift_captain_by_email(_email text, _field_id uuid, _group text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e text := lower(btrim(_email)); uid uuid;
BEGIN
  IF NOT public.is_lead_of(_field_id) THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'invalid email'; END IF;
  IF _group IS NOT NULL AND _group NOT IN ('A','B','C','D') THEN RAISE EXCEPTION 'invalid group'; END IF;
  INSERT INTO public.captain_invites(email, field_id, kind, shift_group) VALUES (e, _field_id, 'captain', _group) ON CONFLICT DO NOTHING;
  SELECT id INTO uid FROM auth.users WHERE lower(email) = e AND email_confirmed_at IS NOT NULL;
  IF uid IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role, field_id, shift_group) VALUES (uid, 'captain', _field_id, _group) ON CONFLICT DO NOTHING;
  END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.revoke_shift_captain_by_email(_email text, _field_id uuid, _group text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e text := lower(btrim(_email));
BEGIN
  IF NOT public.is_lead_of(_field_id) THEN RAISE EXCEPTION 'not allowed'; END IF;
  DELETE FROM public.captain_invites WHERE email = e AND field_id = _field_id AND kind = 'captain' AND shift_group IS NOT DISTINCT FROM _group;
  DELETE FROM public.user_roles WHERE role = 'captain' AND field_id = _field_id AND shift_group IS NOT DISTINCT FROM _group
    AND user_id IN (SELECT id FROM auth.users WHERE lower(email) = e);
END; $$;

-- 9) الكابتن الرئيسي: يعيّنه المدير فقط
CREATE OR REPLACE FUNCTION public.grant_lead_captain_by_email(_email text, _field_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e text := lower(btrim(_email)); uid uuid;
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'invalid email'; END IF;
  INSERT INTO public.captain_invites(email, field_id, kind, shift_group) VALUES (e, _field_id, 'lead_captain', NULL) ON CONFLICT DO NOTHING;
  SELECT id INTO uid FROM auth.users WHERE lower(email) = e AND email_confirmed_at IS NOT NULL;
  IF uid IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role, field_id, shift_group) VALUES (uid, 'lead_captain', _field_id, NULL) ON CONFLICT DO NOTHING;
  END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.revoke_lead_captain_by_email(_email text, _field_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e text := lower(btrim(_email));
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  DELETE FROM public.captain_invites WHERE email = e AND field_id = _field_id AND kind = 'lead_captain';
  DELETE FROM public.user_roles WHERE role = 'lead_captain' AND field_id = _field_id
    AND user_id IN (SELECT id FROM auth.users WHERE lower(email) = e);
END; $$;

-- 10) القائمة: المدير يرى الكل، والكابتن الرئيسي يرى كباتن ملاعبه
DROP FUNCTION IF EXISTS public.list_captains();
CREATE OR REPLACE FUNCTION public.list_captains()
RETURNS TABLE(email text, field_id uuid, field_name text, shift_group text, kind text, active boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT (public.has_role('admin') OR public.has_role('lead_captain')) THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
    SELECT i.email, i.field_id, f.name, i.shift_group, i.kind,
      EXISTS (SELECT 1 FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
              WHERE lower(u.email) = i.email AND r.role = i.kind::public.app_role AND r.field_id = i.field_id
                AND r.shift_group IS NOT DISTINCT FROM i.shift_group) AS active
    FROM public.captain_invites i JOIN public.football_fields f ON f.id = i.field_id
    WHERE public.has_role('admin') OR (i.kind = 'captain' AND public.is_lead_of(i.field_id))
    ORDER BY i.created_at;
END; $$;

REVOKE ALL ON FUNCTION public.can_manage_scope, public.is_lead_of, public.grant_shift_captain_by_email, public.revoke_shift_captain_by_email,
  public.grant_lead_captain_by_email, public.revoke_lead_captain_by_email, public.list_captains FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_scope, public.is_lead_of, public.grant_shift_captain_by_email, public.revoke_shift_captain_by_email,
  public.grant_lead_captain_by_email, public.revoke_lead_captain_by_email, public.list_captains TO authenticated;
