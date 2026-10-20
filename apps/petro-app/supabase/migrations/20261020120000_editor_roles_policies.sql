-- ⚠️ للقاعدة الجديدة فقط. المرحلة 2 من PLAN_ROLES_V4: صلاحيات الكتابة للمحرّرَين (القراءة العامة كما هي).
-- calendar_editor: العطل والمناسبات + إزاحة دورة الورديات.
-- payroll_editor: مواعيد الرواتب + قواعد الأوفرتايم والبدلات (+ المُدخِل القديم moderator يبقى على مواعيد الرواتب فقط).
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['public_holidays','shift_settings'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "config admin write" ON public.%I', t);
    EXECUTE format('CREATE POLICY "config calendar write" ON public.%I FOR ALL TO authenticated USING (public.has_role(''admin'') OR public.has_role(''calendar_editor'')) WITH CHECK (public.has_role(''admin'') OR public.has_role(''calendar_editor''))', t);
  END LOOP;
  EXECUTE 'DROP POLICY IF EXISTS "config admin write" ON public.salary_dates';
  EXECUTE 'CREATE POLICY "config payroll write" ON public.salary_dates FOR ALL TO authenticated USING (public.has_role(''admin'') OR public.has_role(''payroll_editor'')) WITH CHECK (public.has_role(''admin'') OR public.has_role(''payroll_editor''))';
END $$;

DROP POLICY IF EXISTS "payroll staff write" ON public.payroll_calendar;
CREATE POLICY "payroll staff write" ON public.payroll_calendar FOR ALL TO authenticated
  USING (public.has_role('admin') OR public.has_role('moderator') OR public.has_role('payroll_editor'))
  WITH CHECK (public.has_role('admin') OR public.has_role('moderator') OR public.has_role('payroll_editor'));

DROP POLICY IF EXISTS "rules admin write" ON public.payroll_rules;
CREATE POLICY "rules staff write" ON public.payroll_rules FOR ALL TO authenticated
  USING (public.has_role('admin') OR public.has_role('payroll_editor'))
  WITH CHECK (public.has_role('admin') OR public.has_role('payroll_editor'));
