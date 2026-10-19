/**
 * useTrackVisit — registers an anonymous device visit on app mount.
 * Upserts into the `app_visits` table (device_id = unique random UUID stored
 * locally). No personal data, no cookies, GDPR-friendly.
 *
 * Behaviour:
 *  - First load: INSERT with visit_count=1
 *  - Subsequent loads: UPDATE last_seen + increment visit_count
 *  - Throttle: skip if we already pinged in the last 30 min (avoid double-count
 *    from React StrictMode / hot reload)
 */
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

const VISIT_KEY = 'petro_last_visit_ping';
const THROTTLE_MS = 30 * 60 * 1000; // 30 min

function getDeviceId(): string {
  let id = localStorage.getItem('petroshift_device_id');
  if (!id) {
    id = 'device_' + (crypto.randomUUID?.() || Math.random().toString(36).slice(2));
    localStorage.setItem('petroshift_device_id', id);
  }
  return id;
}

function isStandalone(): boolean {
  // detect PWA-installed mode (iOS / Android / desktop)
  // @ts-expect-error iOS Safari standalone flag
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export const useTrackVisit = () => {
  useEffect(() => {
    const ping = async () => {
      try {
        const last = Number(localStorage.getItem(VISIT_KEY) || 0);
        if (Date.now() - last < THROTTLE_MS) return;
        localStorage.setItem(VISIT_KEY, String(Date.now()));

        const device_id = getDeviceId();
        const lang = (localStorage.getItem('petro_lang') || 'ar') as string;
        const ua = navigator.userAgent.substring(0, 250);
        const pwa = isStandalone();

        // Try to update first (existing device)
        const { data: updated, error: updErr } = await supabase
          .from('app_visits')
          .update({
            last_seen: new Date().toISOString(),
            visit_count: undefined, // we'll handle increment via separate path
            user_agent: ua,
            language: lang,
            is_pwa: pwa,
          })
          .eq('device_id', device_id)
          .select('device_id');

        // If update found a row, increment count via RPC-less path: a second update
        if (!updErr && updated && updated.length > 0) {
          // Increment via pg expression isn't available client-side; fetch current
          const { data: row } = await supabase
            .from('app_visits')
            .select('visit_count')
            .eq('device_id', device_id)
            .single();
          if (row) {
            await supabase
              .from('app_visits')
              .update({ visit_count: (row.visit_count || 0) + 1 })
              .eq('device_id', device_id);
          }
          return;
        }

        // No existing row → insert
        await supabase.from('app_visits').insert({
          device_id,
          user_agent: ua,
          language: lang,
          is_pwa: pwa,
          visit_count: 1,
        });
      } catch (e) {
        // Silent — visit tracking should never break the app
        console.warn('[useTrackVisit]', e);
      }
    };

    // Defer 2s to avoid blocking first paint
    const t = setTimeout(ping, 2000);
    return () => clearTimeout(t);
  }, []);
};
