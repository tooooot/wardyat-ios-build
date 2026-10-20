-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية. تُطبَّق وحدها وتُلتزم قبل الهجرة التالية
-- (قيمة enum الجديدة لا تُستعمل في نفس المعاملة التي أُضيفت فيها).
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'lead_captain';
