-- ⚠️ للقاعدة الجديدة فقط (mhdpuqhfrwollagdqvrp). إضافية. المرحلة 2 من PLAN_FOOTBALL_V3.md

-- منع تكرار إرسال تنبيه نفس التجمّع (يُضبط من football-dispatch عند الإرسال)
ALTER TABLE public.football_gatherings ADD COLUMN IF NOT EXISTS announced_at timestamptz;

-- اقتراح أفضل أوقات للتجمّع (اليوم وغداً بتوقيت الرياض، من 07:00 إلى 23:30 كل نصف ساعة).
-- الترتيب: الأكثر وصولاً للتنبيه (متاحون بتنبيهات مفعّلة) ثم الأكثر متاحين ثم الأقرب. بين كل اقتراحين 90 دقيقة على الأقل.
CREATE OR REPLACE FUNCTION public.football_suggest_times(p_field_id uuid, p_group text DEFAULT NULL, p_count int DEFAULT 3)
RETURNS TABLE(slot_at timestamptz, available_count int, push_count int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  start_ts timestamptz := to_timestamp(ceil(extract(epoch FROM now() + interval '15 minutes') / 1800) * 1800);
  end_ts timestamptz := (date_trunc('day', now() AT TIME ZONE 'Asia/Riyadh') + interval '2 days' - interval '30 minutes') AT TIME ZONE 'Asia/Riyadh';
  cand record;
  picked timestamptz[] := '{}';
  n int := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_scope(p_field_id, p_group) THEN RAISE EXCEPTION 'not allowed'; END IF;
  FOR cand IN
    SELECT s.t AS t, c.av AS av, c.pu AS pu
    FROM generate_series(start_ts, end_ts, interval '30 minutes') AS s(t)
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS av, (count(*) FILTER (WHERE f.has_push))::int AS pu
      FROM public.football_free_players(p_field_id, s.t, p_group) f
    ) c
    WHERE extract(hour FROM s.t AT TIME ZONE 'Asia/Riyadh') BETWEEN 7 AND 23 AND c.av > 0
    ORDER BY c.pu DESC, c.av DESC, s.t
  LOOP
    IF NOT EXISTS (SELECT 1 FROM unnest(picked) p WHERE abs(extract(epoch FROM (p - cand.t))) < 5400) THEN
      picked := picked || cand.t;
      slot_at := cand.t; available_count := cand.av; push_count := cand.pu;
      RETURN NEXT;
      n := n + 1;
      EXIT WHEN n >= p_count;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.football_suggest_times(uuid, text, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.football_suggest_times(uuid, text, int) TO authenticated, service_role;
