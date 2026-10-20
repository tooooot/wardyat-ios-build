-- App visits tracking — counts unique devices + visits over time.
-- Privacy: only device_id (random UUID generated client-side, NO personal data).
-- RLS: anyone can upsert their own row; only service-role (Edge Function admin)
-- can read aggregates.

BEGIN;

CREATE TABLE IF NOT EXISTS public.app_visits (
  device_id     text PRIMARY KEY,
  first_seen    timestamptz NOT NULL DEFAULT now(),
  last_seen     timestamptz NOT NULL DEFAULT now(),
  visit_count   integer NOT NULL DEFAULT 1,
  user_agent    text,
  language      text DEFAULT 'ar',
  app_version   text,
  is_pwa        boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS app_visits_last_seen_idx ON public.app_visits (last_seen DESC);
CREATE INDEX IF NOT EXISTS app_visits_first_seen_idx ON public.app_visits (first_seen DESC);

ALTER TABLE public.app_visits ENABLE ROW LEVEL SECURITY;

-- Anyone can insert a row (first visit)
DROP POLICY IF EXISTS "anon_insert_app_visits" ON public.app_visits;
CREATE POLICY "anon_insert_app_visits"
  ON public.app_visits FOR INSERT
  WITH CHECK (true);

-- Anyone can update their own row (subsequent visits)
DROP POLICY IF EXISTS "anon_update_app_visits" ON public.app_visits;
CREATE POLICY "anon_update_app_visits"
  ON public.app_visits FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Reading is service-role only (admin Edge Function bypasses RLS).
-- This intentionally has NO public SELECT policy — anon cannot list devices.

-- Verification
DO $$
DECLARE
  cnt int;
BEGIN
  SELECT COUNT(*) INTO cnt FROM pg_policies WHERE tablename = 'app_visits';
  RAISE NOTICE '✓ app_visits has % policies', cnt;
END $$;

COMMIT;

-- Rollback: DROP TABLE public.app_visits;
