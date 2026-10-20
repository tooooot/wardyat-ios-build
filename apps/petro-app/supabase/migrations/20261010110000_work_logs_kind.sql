-- ⚠️ للقاعدة الجديدة فقط. إضافية: نوع اليوم (عطلة…) لسجل الأوفرتايم؛ NULL = يوم عادي.
ALTER TABLE public.work_logs ADD COLUMN kind_id TEXT CHECK (kind_id IS NULL OR char_length(kind_id) <= 40);
