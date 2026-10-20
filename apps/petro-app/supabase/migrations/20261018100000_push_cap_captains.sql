-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية بالكامل: لا تغيّر شيئاً قائماً.

-- 1) قدرة التطبيق على استلام نداء الكورة بالشاشة الكاملة (أندرويد): 0 = قديم (إشعار عادي)، 2 = يفهم رسائل البيانات
ALTER TABLE public.push_tokens ADD COLUMN IF NOT EXISTS client_cap smallint NOT NULL DEFAULT 0;

-- 2) تعيين كابتن ملعب بالبريد (الأدمن فقط): دعوة تُمنح عند أول دخول، أو فوراً إن كان الحساب موجوداً
CREATE TABLE IF NOT EXISTS public.captain_invites (
  email TEXT NOT NULL CHECK (email = lower(email)),
  field_id UUID NOT NULL REFERENCES public.football_fields(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (email, field_id)
);
ALTER TABLE public.captain_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "captain invites admin" ON public.captain_invites FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));

CREATE OR REPLACE FUNCTION public.apply_captain_invites() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role, field_id)
      SELECT NEW.id, 'captain', i.field_id FROM public.captain_invites i WHERE i.email = lower(NEW.email)
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS apply_captain_invites_ins ON auth.users;
DROP TRIGGER IF EXISTS apply_captain_invites_upd ON auth.users;
CREATE TRIGGER apply_captain_invites_ins AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.apply_captain_invites();
CREATE TRIGGER apply_captain_invites_upd AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
  EXECUTE FUNCTION public.apply_captain_invites();

CREATE OR REPLACE FUNCTION public.grant_captain_by_email(_email TEXT, _field_id UUID) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e TEXT := lower(btrim(_email)); uid UUID;
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'invalid email'; END IF;
  INSERT INTO public.captain_invites(email, field_id) VALUES (e, _field_id) ON CONFLICT DO NOTHING;
  SELECT id INTO uid FROM auth.users WHERE lower(email) = e AND email_confirmed_at IS NOT NULL;
  IF uid IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role, field_id) VALUES (uid, 'captain', _field_id) ON CONFLICT DO NOTHING;
  END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.revoke_captain_by_email(_email TEXT, _field_id UUID) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e TEXT := lower(btrim(_email));
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  DELETE FROM public.captain_invites WHERE email = e AND field_id = _field_id;
  DELETE FROM public.user_roles WHERE role = 'captain' AND field_id = _field_id
    AND user_id IN (SELECT id FROM auth.users WHERE lower(email) = e);
END; $$;

CREATE OR REPLACE FUNCTION public.list_captains() RETURNS TABLE(email TEXT, field_id UUID, field_name TEXT, active BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
    SELECT i.email, i.field_id, f.name,
      EXISTS (SELECT 1 FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
              WHERE lower(u.email) = i.email AND r.role = 'captain' AND r.field_id = i.field_id) AS active
    FROM public.captain_invites i JOIN public.football_fields f ON f.id = i.field_id ORDER BY i.created_at;
END; $$;

REVOKE ALL ON FUNCTION public.apply_captain_invites, public.grant_captain_by_email, public.revoke_captain_by_email, public.list_captains FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_captain_by_email, public.revoke_captain_by_email, public.list_captains TO authenticated;
