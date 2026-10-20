-- Rename awkward titles that read poorly when prefixed with verbs.
-- "بداية إجازة نهاية العام الدراسي" → use "الإجازة الصيفية" instead.

BEGIN;

UPDATE public.public_holidays
SET title = 'الإجازة الصيفية',
    updated_at = now()
WHERE title = 'إجازة نهاية العام الدراسي';

-- (Optional cleanups — uncomment if titles exist:)
-- UPDATE public.public_holidays SET title = 'حساب المواطن' WHERE title LIKE 'حساب المواطن — %';

COMMIT;
