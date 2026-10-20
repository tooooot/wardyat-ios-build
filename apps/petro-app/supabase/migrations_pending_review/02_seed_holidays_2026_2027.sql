-- Seed Saudi national, religious, school + citizen-account events for 2026-2027.
-- Safe to apply on production (uses ON CONFLICT DO NOTHING via title + start_date).
--
-- Categories (column `type`):
--   national       — السعودية: يوم التأسيس، اليوم الوطني
--   religious      — أعياد إسلامية
--   school         — السنة الدراسية + إجازات الميد ترم
--   citizen_account — حساب المواطن (شهرياً)
--   global         — أيام عالمية مهمة (اختياري)

BEGIN;

-- Drop old "Anyone can read" + ensure RLS still allows reads
-- (no schema change — only data).

-- Helper: idempotent insert. We use a unique key (title + start_date).
-- If the column doesn't have a unique constraint, ON CONFLICT will skip via
-- the EXISTS guard.

-- ─── 1. Saudi National Holidays ──────────────────────────────────
INSERT INTO public.public_holidays (title, start_date, end_date, type, is_active)
SELECT v.title, v.start_date::date, v.end_date::date, v.type, true
FROM (VALUES
  ('يوم التأسيس 2026',                  '2026-02-22', '2026-02-22', 'national'),
  ('عيد الفطر المبارك 2026',           '2026-03-20', '2026-03-23', 'religious'),
  ('عيد الأضحى المبارك 2026',          '2026-05-27', '2026-06-01', 'religious'),
  ('اليوم الوطني السعودي 96',           '2026-09-23', '2026-09-23', 'national'),
  ('يوم التأسيس 2027',                  '2027-02-22', '2027-02-22', 'national'),
  ('عيد الفطر المبارك 2027',           '2027-03-09', '2027-03-12', 'religious'),
  ('عيد الأضحى المبارك 2027',          '2027-05-16', '2027-05-21', 'religious'),
  ('اليوم الوطني السعودي 97',           '2027-09-23', '2027-09-23', 'national')
) AS v(title, start_date, end_date, type)
WHERE NOT EXISTS (
  SELECT 1 FROM public.public_holidays h
  WHERE h.title = v.title AND h.start_date = v.start_date::date
);

-- ─── 2. Saudi School Year 2026-2027 ──────────────────────────────
-- Schools close for longer than employees during Eids — overlap is intentional
-- and useful (parents of school children need to see both: their 5-day work
-- holiday AND the longer school break around it).
INSERT INTO public.public_holidays (title, start_date, end_date, type, is_active)
SELECT v.title, v.start_date::date, v.end_date::date, 'school', true
FROM (VALUES
  ('بداية الفصل الدراسي الأول',          '2026-08-23', '2026-08-23'),
  ('إجازة منتصف الفصل الأول',           '2026-10-15', '2026-10-23'),
  ('نهاية الفصل الأول',                 '2026-11-12', '2026-11-12'),
  ('بداية الفصل الدراسي الثاني',        '2026-11-22', '2026-11-22'),
  ('إجازة منتصف الفصل الثاني',          '2027-01-14', '2027-01-22'),
  ('نهاية الفصل الثاني',                '2027-02-11', '2027-02-11'),
  ('بداية الفصل الدراسي الثالث',        '2027-02-21', '2027-02-21'),
  ('إجازة منتصف الفصل الثالث',          '2027-04-15', '2027-04-23'),
  ('الإجازة الصيفية',                   '2027-06-24', '2027-08-22'),
  -- Longer school breaks AROUND Eids (intentionally overlap with employee Eid holidays)
  ('إجازة عيد الفطر — مدارس 2026',     '2026-03-15', '2026-03-28'),
  ('إجازة عيد الأضحى — مدارس 2026',    '2026-05-22', '2026-06-06'),
  ('إجازة عيد الفطر — مدارس 2027',     '2027-03-04', '2027-03-17'),
  ('إجازة عيد الأضحى — مدارس 2027',    '2027-05-11', '2027-05-26')
) AS v(title, start_date, end_date)
WHERE NOT EXISTS (
  SELECT 1 FROM public.public_holidays h
  WHERE h.title = v.title AND h.start_date = v.start_date::date
);

-- ─── 3. Citizen Account (حساب المواطن) — 10th of every month ────
INSERT INTO public.public_holidays (title, start_date, end_date, type, is_active)
SELECT
  'حساب المواطن — ' || to_char(d, 'YYYY-MM') as title,
  d::date,
  d::date,
  'citizen_account',
  true
FROM generate_series(
  '2026-01-10'::date,
  '2027-12-10'::date,
  '1 month'::interval
) AS d
WHERE NOT EXISTS (
  SELECT 1 FROM public.public_holidays h
  WHERE h.title = 'حساب المواطن — ' || to_char(d, 'YYYY-MM')
);

-- ─── 4. Verify counts ─────────────────────────────────────────────
DO $$
DECLARE
  cnt int;
BEGIN
  SELECT COUNT(*) INTO cnt FROM public.public_holidays
  WHERE start_date >= '2026-01-01' AND start_date <= '2027-12-31';
  RAISE NOTICE '✓ public_holidays now has % rows in 2026-2027 range', cnt;
END $$;

COMMIT;

-- Rollback (if needed):
-- DELETE FROM public.public_holidays
-- WHERE start_date >= '2026-01-01'
--   AND title IN (...the titles above...);
