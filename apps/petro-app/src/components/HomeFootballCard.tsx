import { LOCALE, L } from '@/i18n/L';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface Props {
  group: string;
  onOpen: () => void;
}

interface Next { time: string; field: string }

const db = supabase as any;
const timeAr = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });

/** بطاقة الكورة في الرئيسية: تظهر فقط حين يوجد تجمّع قادم لمجموعتي. الكورة نفسها داخل «حسابي»، وسؤال الاهتمام والسكن هناك. */
export function HomeFootballCard({ group, onOpen }: Props) {
  const { user } = useAuth();
  const [next, setNext] = useState<Next | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      try {
        const { data } = await db.from('football_gatherings')
          .select('gathering_time, shift_group, field_id')
          .eq('status', 'active').gte('gathering_time', new Date().toISOString())
          .order('gathering_time', { ascending: true }).limit(10);
        const g = ((data ?? []) as { gathering_time: string; shift_group: string | null; field_id: string }[]).find((x) => !x.shift_group || x.shift_group === group);
        if (!g) { if (alive) setNext(null); return; }
        const { data: f } = await db.from('football_fields').select('name').eq('id', g.field_id).maybeSingle();
        if (alive) setNext({ time: g.gathering_time, field: f?.name ?? L("الملعب") });
      } catch { /* بلا إنترنت: لا بطاقة */ }
    })();
    return () => { alive = false; };
  }, [user, group]);

  if (!next) return null;

  return (
    <div data-testid="home-football" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-l from-emerald-500/15 to-emerald-500/5 p-2.5 text-start active:scale-[0.99]">
      <span className="text-2xl" aria-hidden>⚽</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-foreground">{L("تجمّع قادم:")}{' '}{timeAr(next.time)}</div>
        <div className="truncate text-[11px] text-muted-foreground">{next.field}{' '}{L("— اضغط «سأحضر» أو «لا أستطيع»")}</div>
      </div>
    </div>
  );
}
