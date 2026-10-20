-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية بالكامل.
-- مواعيد الرواتب كما تعلنها الشركة أول كل شهر: صف لكل فترة، مفتاحه يوم الكات أوف.
-- القراءة لكل موظف مسجَّل، والكتابة لمن عنده دور admin فقط.
CREATE TABLE public.payroll_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_end DATE NOT NULL UNIQUE,          -- يوم الكات أوف (آخر يوم في الفترة، شامل)
  stub_date DATE,                           -- نزول كعب الشيك
  salary_date DATE,                         -- نزول الراتب
  note TEXT CHECK (note IS NULL OR char_length(note) <= 200),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (stub_date IS NULL OR stub_date > period_end),
  CHECK (salary_date IS NULL OR salary_date > period_end)
);

ALTER TABLE public.payroll_calendar ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payroll read" ON public.payroll_calendar FOR SELECT TO authenticated USING (true);
CREATE POLICY "payroll admin write" ON public.payroll_calendar FOR ALL TO authenticated
  USING (public.has_role('admin')) WITH CHECK (public.has_role('admin'));

CREATE OR REPLACE FUNCTION public.payroll_calendar_touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER payroll_calendar_touch BEFORE UPDATE ON public.payroll_calendar
  FOR EACH ROW EXECUTE FUNCTION public.payroll_calendar_touch();
