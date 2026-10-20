-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp)، إضافة فقط.
-- حسابات الموظفين للكورة والتنبيهات: بيانات الملف والجدول اليومي الفعلي (يتغير بالتبديل/التغطية 8 أو 12 ساعة).
-- الراتب والأوفرتايم والبدلات تبقى محلية على الجوال ولا تُرفع هنا إطلاقاً.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS lives_in_housing boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS shift_group text CHECK (shift_group IN ('A','B','C','D'));

CREATE TABLE IF NOT EXISTS public.schedule_days (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  shift_type text NOT NULL CHECK (shift_type IN ('morning','afternoon','night','off')),
  hours smallint NOT NULL DEFAULT 8 CHECK (hours IN (8, 12)),
  source text NOT NULL DEFAULT 'pattern' CHECK (source IN ('pattern','override')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS schedule_days_day_idx ON public.schedule_days (day);
ALTER TABLE public.schedule_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY "schedule own select" ON public.schedule_days FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "schedule own insert" ON public.schedule_days FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "schedule own update" ON public.schedule_days FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "schedule own delete" ON public.schedule_days FOR DELETE TO authenticated USING (user_id = auth.uid());
