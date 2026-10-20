-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية. المرحلة 3 من PLAN_FOOTBALL_V3.md (تنبيهات الكابتن)

-- سجلّ التنبيهات المرسلة للكباتن لمنع التكرار (تنبيه واحد لكل كابتن/نطاق/نوع/يوم/تجمّع)
CREATE TABLE IF NOT EXISTS public.captain_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('suggest','full','low')),
  field_id uuid NOT NULL REFERENCES public.football_fields(id) ON DELETE CASCADE,
  shift_group text NOT NULL DEFAULT '',
  gathering_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
  day date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, field_id, shift_group, gathering_id, day)
);
ALTER TABLE public.captain_alerts ENABLE ROW LEVEL SECURITY;  -- بلا سياسات: للخادم (service) فقط

-- من يُنبَّه: كل كابتن/كابتن رئيسي × الملاعب التي يغطيها (field_id NULL = كل الملاعب) × مجموعته ('' = كل المجموعات)
CREATE OR REPLACE FUNCTION public.captain_alert_targets()
RETURNS TABLE(user_id uuid, field_id uuid, field_name text, shift_group text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT r.user_id, f.id, f.name, coalesce(r.shift_group, '')
  FROM public.user_roles r
  JOIN public.football_fields f ON (r.field_id IS NULL OR r.field_id = f.id)
  WHERE r.role IN ('captain', 'lead_captain');
$$;
REVOKE ALL ON FUNCTION public.captain_alert_targets() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captain_alert_targets() TO service_role;
