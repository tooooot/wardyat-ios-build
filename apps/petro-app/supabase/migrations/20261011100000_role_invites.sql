-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية بالكامل.
-- دعوات أدوار بالبريد: يُعيَّن الشخص قبل أن يسجّل دخوله، ويُمنح الدور عند أول دخول بإيميل موثَّق.
-- admin = كل الصلاحيات + تعيين غيره؛ moderator = «مُدخِل بيانات» (يضيف مواعيد الشركة).
CREATE TABLE public.role_invites (
  email TEXT NOT NULL CHECK (email = lower(email)),
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (email, role)
);
ALTER TABLE public.role_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "invites admin" ON public.role_invites FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));

-- منح الدعوات المطابقة (فقط إذا كان البريد موثَّقاً)
CREATE OR REPLACE FUNCTION public.apply_role_invites() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role)
      SELECT NEW.id, i.role FROM public.role_invites i WHERE i.email = lower(NEW.email)
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER apply_role_invites_ins AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.apply_role_invites();
CREATE TRIGGER apply_role_invites_upd AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
  EXECUTE FUNCTION public.apply_role_invites();

-- تعيين بالبريد (للأدمن فقط): يمنح فوراً إن كان الحساب موجوداً، ويحفظ دعوة دائماً
CREATE OR REPLACE FUNCTION public.grant_role_by_email(_email TEXT, _role public.app_role) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e TEXT := lower(btrim(_email)); uid UUID;
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'invalid email'; END IF;
  INSERT INTO public.role_invites(email, role) VALUES (e, _role) ON CONFLICT DO NOTHING;
  SELECT id INTO uid FROM auth.users WHERE lower(email) = e AND email_confirmed_at IS NOT NULL;
  IF uid IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (uid, _role) ON CONFLICT DO NOTHING;
  END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.revoke_role_by_email(_email TEXT, _role public.app_role) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE e TEXT := lower(btrim(_email));
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  -- لا يسحب الأدمن صلاحية نفسه بالخطأ فيُقفل عليه
  IF _role = 'admin' AND EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND lower(email) = e) THEN
    RAISE EXCEPTION 'cannot revoke own admin';
  END IF;
  DELETE FROM public.role_invites WHERE email = e AND role = _role;
  DELETE FROM public.user_roles WHERE role = _role AND field_id IS NULL
    AND user_id IN (SELECT id FROM auth.users WHERE lower(email) = e);
END; $$;

-- قائمة أصحاب الأدوار مع بريدهم (للأدمن فقط)
CREATE OR REPLACE FUNCTION public.list_role_holders() RETURNS TABLE(email TEXT, role public.app_role, active BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.has_role('admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
    SELECT i.email, i.role,
      EXISTS (SELECT 1 FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
              WHERE lower(u.email) = i.email AND r.role = i.role) AS active
    FROM public.role_invites i ORDER BY i.created_at;
END; $$;

REVOKE ALL ON FUNCTION public.grant_role_by_email, public.revoke_role_by_email, public.list_role_holders FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_role_by_email, public.revoke_role_by_email, public.list_role_holders TO authenticated;

-- «مُدخِل البيانات» (moderator) يضيف مواعيد الشركة أيضاً
DROP POLICY "payroll admin write" ON public.payroll_calendar;
CREATE POLICY "payroll staff write" ON public.payroll_calendar FOR ALL TO authenticated
  USING (public.has_role('admin') OR public.has_role('moderator'))
  WITH CHECK (public.has_role('admin') OR public.has_role('moderator'));

-- صاحب التطبيق
INSERT INTO public.role_invites(email, role) VALUES ('fffaafff@gmail.com', 'admin');
