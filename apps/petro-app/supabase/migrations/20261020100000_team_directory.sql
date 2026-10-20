-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية بالكامل.
-- المرحلة 1 من PLAN_ROLES_V4: قائمة المسجّلين مع أدوارهم، المنح بالاختيار (متعدد الأدوار)، وسجل تدقيق.

-- 1) سجل التدقيق: يُملأ بمُشغِّل على user_roles فيشمل كل مسارات المنح/السحب (بالبريد، بالاختيار، بالدعوة عند أول دخول)
CREATE TABLE IF NOT EXISTS public.role_audit (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  action text NOT NULL CHECK (action IN ('grant','revoke')),
  actor uuid,            -- NULL = النظام (تفعيل دعوة عند أول دخول أو حذف حساب)
  actor_email text,
  target_user uuid NOT NULL,
  target_email text,
  role text NOT NULL,
  field_id uuid,
  shift_group text
);
ALTER TABLE public.role_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit admin read" ON public.role_audit;
CREATE POLICY "audit admin read" ON public.role_audit FOR SELECT TO authenticated USING (public.has_role('admin'));

CREATE OR REPLACE FUNCTION public.log_role_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE r public.user_roles; a uuid := auth.uid();
BEGIN
  r := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  INSERT INTO public.role_audit(action, actor, actor_email, target_user, target_email, role, field_id, shift_group)
  VALUES (CASE WHEN TG_OP = 'DELETE' THEN 'revoke' ELSE 'grant' END,
          a, (SELECT email::text FROM auth.users WHERE id = a),
          r.user_id, (SELECT email::text FROM auth.users WHERE id = r.user_id),
          r.role::text, r.field_id, r.shift_group);
  RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS user_roles_audit ON public.user_roles;
CREATE TRIGGER user_roles_audit AFTER INSERT OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.log_role_change();

-- 2) دليل الفريق: كل المسجّلين مع أدوارهم (للمدير فقط)
CREATE OR REPLACE FUNCTION public.team_directory()
RETURNS TABLE(user_id uuid, display_name text, email text, provider text, roles jsonb, last_active timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
    SELECT p.id, p.display_name, u.email::text, p.provider,
           coalesce((SELECT jsonb_agg(jsonb_build_object('role', r.role, 'field_id', r.field_id, 'field_name', f.name, 'shift_group', r.shift_group) ORDER BY r.role, f.name)
                     FROM public.user_roles r LEFT JOIN public.football_fields f ON f.id = r.field_id WHERE r.user_id = p.id), '[]'::jsonb),
           p.updated_at
    FROM public.profiles p JOIN auth.users u ON u.id = p.id
    ORDER BY p.created_at DESC;
END; $$;

-- 3) منح/سحب دور لمسجَّل بالاختيار (لا يحذف أدواره الأخرى). الكابتن الرئيسي يمنح كابتن وردية ضمن ملاعبه فقط.
CREATE OR REPLACE FUNCTION public.grant_role_to_user(_uid uuid, _role public.app_role, _field_id uuid DEFAULT NULL, _group text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF _role = 'captain' THEN
    IF _field_id IS NULL OR NOT public.is_lead_of(_field_id) THEN RAISE EXCEPTION 'not allowed'; END IF;
  ELSIF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF _role IN ('captain','lead_captain') AND _field_id IS NULL THEN RAISE EXCEPTION 'field required'; END IF;
  IF _role <> 'captain' AND _group IS NOT NULL THEN RAISE EXCEPTION 'group only for captain'; END IF;
  IF _group IS NOT NULL AND _group NOT IN ('A','B','C','D') THEN RAISE EXCEPTION 'invalid group'; END IF;
  IF _role NOT IN ('captain','lead_captain') THEN _field_id := NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _uid) THEN RAISE EXCEPTION 'unknown user'; END IF;
  INSERT INTO public.user_roles(user_id, role, field_id, shift_group) VALUES (_uid, _role, _field_id, _group) ON CONFLICT DO NOTHING;
END; $$;

CREATE OR REPLACE FUNCTION public.revoke_role_from_user(_uid uuid, _role public.app_role, _field_id uuid DEFAULT NULL, _group text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e text;
BEGIN
  IF _role = 'captain' THEN
    IF _field_id IS NULL OR NOT public.is_lead_of(_field_id) THEN RAISE EXCEPTION 'not allowed'; END IF;
  ELSIF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF _role = 'admin' AND _uid = auth.uid() THEN RAISE EXCEPTION 'cannot revoke own admin'; END IF;
  IF _role NOT IN ('captain','lead_captain') THEN _field_id := NULL; END IF;
  DELETE FROM public.user_roles WHERE user_id = _uid AND role = _role
    AND field_id IS NOT DISTINCT FROM _field_id AND shift_group IS NOT DISTINCT FROM _group;
  -- أزل الدعوة المقابلة كي لا تظهر «بانتظار أول دخول» وتُعاد
  SELECT lower(email) INTO e FROM auth.users WHERE id = _uid;
  IF _role IN ('captain','lead_captain') THEN
    DELETE FROM public.captain_invites WHERE email = e AND kind = _role::text AND field_id = _field_id AND shift_group IS NOT DISTINCT FROM _group;
  ELSE
    DELETE FROM public.role_invites WHERE email = e AND role = _role;
  END IF;
END; $$;

-- 4) آخر عمليات المنح/السحب (للمدير)
CREATE OR REPLACE FUNCTION public.role_audit_recent(_limit int DEFAULT 40)
RETURNS TABLE(at timestamptz, action text, actor_email text, target_email text, role text, field_name text, shift_group text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
    SELECT a.at, a.action, a.actor_email, a.target_email, a.role, f.name, a.shift_group
    FROM public.role_audit a LEFT JOIN public.football_fields f ON f.id = a.field_id
    ORDER BY a.at DESC, a.id DESC LIMIT least(greatest(_limit, 1), 200);
END; $$;

REVOKE ALL ON FUNCTION public.team_directory, public.grant_role_to_user, public.revoke_role_from_user, public.role_audit_recent, public.log_role_change FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_directory, public.grant_role_to_user, public.revoke_role_from_user, public.role_audit_recent TO authenticated;
