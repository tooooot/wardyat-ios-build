-- ⚠️ DO NOT APPLY UNTIL VERIFIED ON STAGING
-- Purpose: Stop the public from being able to read admin_password via the
-- "Anyone can read settings" policy.
--
-- Strategy: Replace the open SELECT policy with one that hides admin_password.
-- The Edge Function (admin-actions) uses SUPABASE_SERVICE_ROLE_KEY and bypasses
-- RLS, so it continues to read admin_password normally.

BEGIN;

-- 1) Drop the old open-read policy (name from your existing migration)
DROP POLICY IF EXISTS "Anyone can read settings" ON public.app_settings;

-- 2) Create a new restrictive policy: anyone can read settings EXCEPT admin_password
CREATE POLICY "Public can read non-secret settings"
  ON public.app_settings
  FOR SELECT
  USING (setting_key NOT IN ('admin_password'));

-- 3) Verify: this query should return rows for normal settings, BUT NOT admin_password
-- SELECT setting_key FROM app_settings WHERE setting_key = 'admin_password';
-- Expected: 0 rows when run from anon key. Run from service role to confirm it still exists.

COMMIT;

-- Rollback (if needed):
-- BEGIN;
--   DROP POLICY "Public can read non-secret settings" ON public.app_settings;
--   CREATE POLICY "Anyone can read settings" ON public.app_settings FOR SELECT USING (true);
-- COMMIT;
