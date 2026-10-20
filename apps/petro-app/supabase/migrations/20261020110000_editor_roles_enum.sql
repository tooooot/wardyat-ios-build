-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية. تُطبَّق وحدها وتُلتزم قبل الهجرة التالية
-- (قيمة enum الجديدة لا تُستعمل في نفس المعاملة التي أُضيفت فيها). المرحلة 2 من PLAN_ROLES_V4.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'calendar_editor';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'payroll_editor';
