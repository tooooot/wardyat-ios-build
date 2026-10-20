-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافة فقط، لا تمس شيئاً قائماً ولا قاعدة الويب القديمة.
-- قواعد البدلات والخصومات: ثابتة لكل المستخدمين، قراءة عامة بلا دخول، والكتابة للأدمن فقط.
CREATE TABLE IF NOT EXISTS public.payroll_rules (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payroll_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rules read" ON public.payroll_rules FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "rules admin write" ON public.payroll_rules FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));
INSERT INTO public.payroll_rules (id, rules) VALUES ('default', '{}'::jsonb) ON CONFLICT DO NOTHING;
