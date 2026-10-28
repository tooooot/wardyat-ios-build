import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useFootballPush } from '@/hooks/useFootballPush';

interface Props {
  group: string;
  onOpen: () => void;
  /** يسكن في سكن الشركة؟ (يحدد الملاعب التي تصله) */
  onSetHousing?: (v: boolean) => void;
}

interface Next { time: string; field: string }

const db = supabase as any;
const KEY = 'home-football-dismissed-v1';
const timeAr = (iso: string) =>
  new Date(iso).toLocaleString('ar-SA', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });

/** بطاقة الكورة في الرئيسية: تُرجع الناس للكورة بدل أن تختبئ في تبويب لا يفتحونه */
const INTEREST = 'home-football-interest-v1';
const HOUSING = 'home-football-housing-asked-v1';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export function HomeFootballCard({ group, onOpen, onSetHousing }: Props) {
  const { user } = useAuth();
  const push = useFootballPush();
  const [interest, setInterest] = useState(() => read(INTEREST));
  const [housingAsked, setHousingAsked] = useState(() => read(HOUSING) === '1');
  const [next, setNext] = useState<Next | null>(null);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === new Date().toDateString(); } catch { return false; } });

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
        if (alive) setNext({ time: g.gathering_time, field: f?.name ?? 'الملعب' });
      } catch { /* بلا إنترنت — تبقى الدعوة العامة */ }
    })();
    return () => { alive = false; };
  }, [user, group]);

  // سؤال أول مرة (للمسجَّل): تحب الكورة؟ — «لا أهتم» توقفها نهائياً فلا يزعجه شيء
  if (user && interest === 'no') return null;
  if (user && !interest) {
    return (
      <div data-testid="home-football-ask" className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
        <div className="text-sm font-bold text-foreground">⚽ تحب تلعب كورة مع زملاء الدوام؟</div>
        <div className="text-[11px] text-muted-foreground">نخبرك فقط بتجمّع يناسب جدولك. تقدر توقفها متى شئت.</div>
        <div className="flex gap-2">
          <button className="flex-1 rounded-lg bg-primary py-2 text-sm font-bold text-primary-foreground" onClick={() => { write(INTEREST, 'yes'); setInterest('yes'); }}>أكيد</button>
          <button data-testid="home-football-no" className="flex-1 rounded-lg border border-border py-2 text-sm" onClick={() => { write(INTEREST, 'no'); setInterest('no'); void push.setOptout(true); }}>لا أهتم</button>
        </div>
      </div>
    );
  }
  // ثم: هل تسكن في سكن الشركة؟ (ملاعب السكن لا تصل غير الساكنين)
  if (user && interest === 'yes' && !housingAsked && onSetHousing) {
    const answer = (v: boolean) => { onSetHousing(v); write(HOUSING, '1'); setHousingAsked(true); };
    return (
      <div data-testid="home-football-housing" className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
        <div className="text-sm font-bold text-foreground">أين تسكن؟</div>
        <div className="text-[11px] text-muted-foreground">بعض الملاعب داخل سكن الشركة ولا تهم من يسكن خارجه.</div>
        <div className="flex gap-2">
          <button className="flex-1 rounded-lg bg-primary py-2 text-sm font-bold text-primary-foreground" onClick={() => answer(true)}>في سكن الشركة</button>
          <button className="flex-1 rounded-lg border border-border py-2 text-sm" onClick={() => answer(false)}>خارج السكن</button>
        </div>
      </div>
    );
  }

  if (hidden && !next) return null;

  const dismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    try { localStorage.setItem(KEY, new Date().toDateString()); } catch { /* ignore */ }
    setHidden(true);
  };

  return (
    <div data-testid="home-football" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-l from-emerald-500/15 to-emerald-500/5 p-2.5 text-right active:scale-[0.99]">
      <span className="text-2xl" aria-hidden>⚽</span>
      <div className="min-w-0 flex-1">
        {next ? (
          <>
            <div className="text-sm font-bold text-foreground">تجمّع قادم: {timeAr(next.time)}</div>
            <div className="truncate text-[11px] text-muted-foreground">{next.field} — اضغط وقل «جاي» أو «ما أقدر»</div>
          </>
        ) : (
          <>
            <div className="text-sm font-bold text-foreground">الكورة شغّالة — جرّبها</div>
            <div className="text-[11px] text-muted-foreground leading-snug">{user ? 'اختر ملعبك وتصلك دعوات تناسب دوامك فقط' : 'سجّل دخولك مرة وحدة وتصلك تجمّعات تناسب دوامك'}</div>
          </>
        )}
      </div>
      {!next && <button onClick={dismiss} aria-label="إخفاء اليوم" className="shrink-0 px-1 text-xs text-muted-foreground">✕</button>}
    </div>
  );
}
