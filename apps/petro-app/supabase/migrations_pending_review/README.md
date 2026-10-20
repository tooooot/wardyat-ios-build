# Migrations Pending Review

These SQL files **fix critical security issues** but have not been applied to
production yet. Each one is reversible (rollback included).

## Order to apply

### Step 1 — `01_hide_admin_password_from_public.sql`
**What**: Stops anonymous users from reading `admin_password` via Supabase's
public anon key. The Edge Function still reads it (uses service role key).

**Risk**: Low — only changes a SELECT policy, no data altered.

**How to verify (after applying)**:
```bash
# From anon key — should return EMPTY:
curl "https://kjranqrbbcnfubctlwzb.supabase.co/rest/v1/app_settings?setting_key=eq.admin_password" \
  -H "apikey: <ANON_KEY>"

# Login from /ctrl-ops-2025 with the current password — should still work.
```

### Step 2 — Hash the existing plaintext password
**Do this AFTER deploying the new Edge Function** (which now hashes on
`change_password`).

Just log in to admin, go to Settings tab → "Change Password" → enter the
current password as new (or pick a new one). The new code will hash it
before storing. After this, the value in DB will be `$2a$...` instead of
plaintext.

### Step 3 — (Optional) Tighten football_subscriptions RLS
TODO: device_id-based identity is spoofable. Long-term fix is to add Supabase
Auth (anonymous sign-in works for this use case). Not blocking — schedule
within 30 days.

## How to apply

Each file is plain SQL. Run via:
- Supabase Studio → SQL Editor → paste file content → Run
- OR `psql` with the connection string from Project Settings → Database

**Do NOT** copy these into `supabase/migrations/` until you've verified them on
a non-production project.
