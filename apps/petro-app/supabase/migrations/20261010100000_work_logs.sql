-- ⚠️ للقاعدة الجديدة (تطبيقا الجوال) فقط — mhdpuqhfrwollagdqvrp. إضافية بالكامل، لا تمس أي جدول قائم.
-- سجل الأوفرتايم اليومي لكل موظف (المرحلة 1). كل مستخدم يرى سجلاته فقط.
CREATE TABLE public.work_logs (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  overtime_hours NUMERIC(4,1) NOT NULL CHECK (overtime_hours > 0 AND overtime_hours <= 12),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, log_date)
);

ALTER TABLE public.work_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own work_logs select" ON public.work_logs FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own work_logs insert" ON public.work_logs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own work_logs update" ON public.work_logs FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "own work_logs delete" ON public.work_logs FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.work_logs_touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER work_logs_touch BEFORE UPDATE ON public.work_logs FOR EACH ROW EXECUTE FUNCTION public.work_logs_touch();
