import { L, LOCALE, isEN } from '@/i18n/L';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// القاعدة تسمح للمدير وحده بكل ما هنا (RLS + دوال admin_*)؛ الواجهة لا تُظهر الصفحة لغيره.
const db = supabase as any;

interface Field { id: string; name: string; requires_housing: boolean }
interface Player { user_id: string; display_name: string | null; email: string; provider: string | null; shift_group: string | null; lives_in_housing: boolean; banned: boolean; has_push: boolean; field_ids: string[]; last_active: string }
interface Gathering { id: string; field_id: string; gathering_time: string; status: string; shift_group: string | null; announced_at: string | null; max_players: number | null }
interface Holiday { id: string; title: string; start_date: string; end_date: string; is_active: boolean | null; type?: string | null; note?: string | null }

const WINDOWS: { key: string; label: string; def: [number, number] }[] = [
  { key: 'morning8', label: L("صباح 8 ساعات (6–14)"), def: [17, 22] },
  { key: 'afternoon8', label: L("عصر 8 ساعات (14–22)"), def: [8, 13] },
  { key: 'night8', label: L("ليل 8 ساعات (22–6)"), def: [15, 20] },
  { key: 'day12', label: L("نهار 12 ساعة (6–18)"), def: [19.5, 22.5] },
  { key: 'night12', label: L("ليل 12 ساعة (18–6)"), def: [13, 16] },
  { key: 'off', label: L("يوم الراحة"), def: [15, 24] },
];
const DAYS: [string, string][] = [['sunday', L("الأحد")], ['monday', L("الاثنين")], ['tuesday', L("الثلاثاء")], ['wednesday', L("الأربعاء")], ['thursday', L("الخميس")], ['friday', L("الجمعة")], ['saturday', L("السبت")]];
const fmt = (iso: string) => new Date(iso).toLocaleString(LOCALE, { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });

function Section({ id, title, children, openSignal }: { id: string; title: string; children: React.ReactNode; openSignal?: { id: string; n: number } | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (openSignal?.id === id) {
      setOpen(true);
      setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  }, [openSignal, id]);
  return (
    <div ref={ref} data-testid={`admin-sec-${id}`} className="rounded-2xl border border-border bg-card">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-start">
        <span className="font-bold text-foreground">{title}</span>
        <span className="text-xs text-muted-foreground">{open ? L("إخفاء") : L("فتح")}</span>
      </button>
      {open && <div className="space-y-3 border-t border-border p-4">{children}</div>}
    </div>
  );
}

// ───────── الملاعب ─────────
export function FieldsSection() {
  const [fields, setFields] = useState<Field[]>([]);
  const [name, setName] = useState('');
  const [housing, setHousing] = useState(false);
  const load = useCallback(async () => {
    const { data } = await db.from('football_fields').select('id, name, requires_housing').order('created_at');
    setFields((data ?? []) as Field[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const add = async () => {
    const { error } = await db.from('football_fields').insert({ name: name.trim(), requires_housing: housing });
    if (error) { toast.error(L("تعذّر إضافة الملعب")); return; }
    setName(''); setHousing(false); toast.success(L("أُضيف الملعب")); void load();
  };
  const save = async (f: Field, patch: Partial<Field>) => {
    const { error } = await db.from('football_fields').update(patch).eq('id', f.id);
    if (error) { toast.error(L("تعذّر الحفظ")); return; }
    void load();
  };
  return (
    <>
      <p className="text-xs text-muted-foreground">{L("«للسكن» = لا يصل التنبيه إلا لساكني سكن الشركة.")}</p>
      {fields.map((f) => (
        <div key={f.id} className="flex items-center gap-2">
          <Input defaultValue={f.name} aria-label={L("اسم الملعب")} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== f.name) void save(f, { name: v }); }} />
          <label className="flex shrink-0 items-center gap-1 text-xs">
            <input type="checkbox" checked={f.requires_housing} onChange={(e) => void save(f, { requires_housing: e.target.checked })} />{' '}{L("للسكن")}
          </label>
        </div>
      ))}
      <div className="flex items-center gap-2 border-t border-border pt-3">
        <Input data-testid="field-new-name" placeholder={L("ملعب جديد")} value={name} onChange={(e) => setName(e.target.value)} />
        <label className="flex shrink-0 items-center gap-1 text-xs"><input type="checkbox" checked={housing} onChange={(e) => setHousing(e.target.checked)} />{' '}{L("للسكن")}</label>
        <Button size="sm" disabled={!name.trim()} data-testid="field-add" onClick={add}>{L("إضافة")}</Button>
      </div>
    </>
  );
}

// ───────── القواعد: نوافذ الفراغ + عتبة تنبيه الكابتن (football_rules.rules) ─────────
export function RulesSection() {
  const [rules, setRules] = useState<Record<string, any>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => {
    db.from('football_rules').select('rules').eq('id', 'default').maybeSingle().then(({ data }: any) => {
      const r = (data?.rules ?? {}) as Record<string, any>;
      setRules(r);
      const d: Record<string, string> = {};
      for (const w of WINDOWS) { const v = r[w.key] ?? w.def; d[`${w.key}.0`] = String(v[0]); d[`${w.key}.1`] = String(v[1]); }
      d.threshold = String(r.captain_alert_threshold ?? 10); d.from = String(r.captain_alert_from ?? 8); d.to = String(r.captain_alert_to ?? 22);
      setDraft(d);
    });
  }, []);
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const save = async () => {
    const next: Record<string, any> = { ...rules };
    for (const w of WINDOWS) {
      const a = parseFloat(draft[`${w.key}.0`]), b = parseFloat(draft[`${w.key}.1`]);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b > 24 || a >= b) { toast.error(L("نافذة غير صحيحة: {0}", w.label)); return; }
      next[w.key] = [a, b];
    }
    const th = parseInt(draft.threshold, 10), fr = parseInt(draft.from, 10), to = parseInt(draft.to, 10);
    if (!(th >= 1 && th <= 100) || !(fr >= 0 && to <= 24 && fr < to)) { toast.error(L("عتبة أو ساعات تنبيه الكابتن غير صحيحة")); return; }
    next.captain_alert_threshold = th; next.captain_alert_from = fr; next.captain_alert_to = to;
    const { error } = await db.from('football_rules').update({ rules: next, updated_at: new Date().toISOString() }).eq('id', 'default');
    if (error) { toast.error(L("تعذّر الحفظ")); return; }
    setRules(next); toast.success(L("حُفظت القواعد"));
  };
  return (
    <>
      <p className="text-xs text-muted-foreground leading-relaxed">{L("نافذة الفراغ = الساعات (بتوقيت الرياض، 0–24) التي يُعدّ فيها صاحب هذه الوردية متاحاً للعب في يوم ورديته. التنبيه لا يصل إلا داخل نافذته.")}</p>
      {WINDOWS.map((w) => (
        <div key={w.key} className="flex items-center justify-between gap-2 text-sm">
          <span className="flex-1">{w.label}</span>
          <Input className="w-16" type="number" step="0.5" aria-label={L("{0} من", w.label)} value={draft[`${w.key}.0`] ?? ''} onChange={(e) => set(`${w.key}.0`, e.target.value)} />
          <span>{L("إلى")}</span>
          <Input className="w-16" type="number" step="0.5" aria-label={L("{0} إلى", w.label)} value={draft[`${w.key}.1`] ?? ''} onChange={(e) => set(`${w.key}.1`, e.target.value)} />
        </div>
      ))}
      <div className="space-y-2 border-t border-border pt-3">
        <div className="text-xs font-semibold text-muted-foreground">{L("تنبيهات الكابتن")}</div>
        <label className="flex items-center justify-between text-sm">{L("أقل عدد متاحين لتنبيه «فرصة تجمّع»")}<Input className="w-20" type="number" aria-label={L("عتبة التنبيه")} value={draft.threshold ?? ''} onChange={(e) => set('threshold', e.target.value)} /></label>
        <label className="flex items-center justify-between text-sm">{L("يُرسل من الساعة")}<Input className="w-20" type="number" aria-label={L("من الساعة")} value={draft.from ?? ''} onChange={(e) => set('from', e.target.value)} /></label>
        <label className="flex items-center justify-between text-sm">{L("إلى الساعة")}<Input className="w-20" type="number" aria-label={L("إلى الساعة")} value={draft.to ?? ''} onChange={(e) => set('to', e.target.value)} /></label>
      </div>
      <Button data-testid="rules-save" className="w-full" onClick={save}>{L("حفظ القواعد")}</Button>
    </>
  );
}

// ───────── التجمّع المتكرر (football_settings) ─────────
interface Setting { id: string; field_id: string; play_time: string; reminder_minutes: number; is_active: boolean; notification_days: string[] }
export function RecurringSection() {
  const [fields, setFields] = useState<Field[]>([]);
  const [rows, setRows] = useState<Setting[]>([]);
  const load = useCallback(async () => {
    const [f, s] = await Promise.all([db.from('football_fields').select('id, name, requires_housing'), db.from('football_settings').select('*')]);
    setFields((f.data ?? []) as Field[]); setRows((s.data ?? []) as Setting[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const upsert = async (fieldId: string, patch: Partial<Setting>) => {
    const cur = rows.find((r) => r.field_id === fieldId);
    const { error } = cur
      ? await db.from('football_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', cur.id)
      : await db.from('football_settings').insert({ field_id: fieldId, play_time: '16:00', reminder_minutes: 120, is_active: false, notification_days: DAYS.map((d) => d[0]), ...patch });
    if (error) { toast.error(L("تعذّر الحفظ")); return; }
    void load();
  };
  return (
    <>
      <p className="text-xs text-muted-foreground leading-relaxed">{L("تجمّع يومي تلقائي: قبل وقت اللعب بالمدة المحددة يُنشئ النظام التجمّع (لكل المجموعات) وينبّه المتاحين وقتها، في الأيام المختارة.")}</p>
      {fields.map((f) => {
        const s = rows.find((r) => r.field_id === f.id);
        return (
          <div key={f.id} className="space-y-2 rounded-xl border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">{f.name}</span>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!!s?.is_active} onChange={(e) => void upsert(f.id, { is_active: e.target.checked })} />{' '}{L("مفعّل")}</label>
            </div>
            {s && (
              <>
                <div className="flex items-center gap-2 text-sm">
                  <span>{L("وقت اللعب")}</span>
                  <Input className="w-28" type="time" aria-label={L("وقت اللعب")} defaultValue={String(s.play_time).slice(0, 5)} onBlur={(e) => { if (e.target.value) void upsert(f.id, { play_time: e.target.value }); }} />
                  <span>{L("التنبيه قبله بـ")}</span>
                  <Input className="w-16" type="number" aria-label={L("دقائق قبل")} defaultValue={s.reminder_minutes} onBlur={(e) => { const v = parseInt(e.target.value, 10); if (v >= 5 && v <= 600) void upsert(f.id, { reminder_minutes: v }); }} />
                  <span>{L("د")}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map(([k, label]) => (
                    <label key={k} className="flex items-center gap-1 text-xs">
                      <input type="checkbox" checked={s.notification_days.includes(k)} onChange={(e) => void upsert(f.id, { notification_days: e.target.checked ? [...s.notification_days, k] : s.notification_days.filter((x) => x !== k) })} />{label}
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

// ───────── اللاعبون ─────────
export function PlayersSection() {
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const load = useCallback(async () => {
    const [p, f] = await Promise.all([db.rpc('admin_players'), db.from('football_fields').select('id, name, requires_housing')]);
    setPlayers(p.error ? [] : ((p.data ?? []) as Player[])); setFields((f.data ?? []) as Field[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const stats = useMemo(() => {
    const ps = players ?? [];
    const byGroup: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, '—': 0 };
    ps.forEach((p) => { byGroup[p.shift_group ?? '—'] = (byGroup[p.shift_group ?? '—'] ?? 0) + 1; });
    return { total: ps.length, push: ps.filter((p) => p.has_push).length, subscribed: ps.filter((p) => p.field_ids.length > 0).length, byGroup };
  }, [players]);
  const ban = async (p: Player) => {
    if (!window.confirm(p.banned ? L("رفع الحظر عن هذا اللاعب؟") : L("حظر هذا اللاعب من الكورة؟ تُمسح اشتراكاته ورموز تنبيهاته."))) return;
    const { error } = await db.rpc('admin_set_banned', { _uid: p.user_id, _banned: !p.banned });
    if (error) { toast.error(L("تعذّر التنفيذ")); return; }
    void load();
  };
  if (players === null) return <div className="text-sm text-muted-foreground">{L("جارٍ التحميل…")}</div>;
  return (
    <>
      <div data-testid="players-stats" className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg border border-border p-2"><div className="text-lg font-bold">{stats.total}</div>{L("حسابات")}</div>
        <div className="rounded-lg border border-border p-2"><div className="text-lg font-bold">{stats.subscribed}</div>{L("مشتركون")}</div>
        <div className="rounded-lg border border-border p-2"><div className="text-lg font-bold">{stats.push}</div>{L("تنبيهات مفعّلة")}</div>
      </div>
      <div className="text-xs text-muted-foreground">{L("المجموعات:")}{' '}{Object.entries(stats.byGroup).map(([g, n]) => `${g}: ${n}`).join(' — ')}</div>
      {players.map((p) => (
        <div key={p.user_id} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{p.display_name || '—'} {p.banned && <span className="text-destructive">{L("(محظور)")}</span>}</div>
            <div dir="ltr" className="truncate text-right text-[11px] text-muted-foreground">{p.email}</div>
            <div className="text-[11px] text-muted-foreground">
              {p.shift_group ? L("مجموعة {0}", p.shift_group) : L("بلا مجموعة")}{p.lives_in_housing ? L(" — سكن") : ''} — {p.has_push ? L("تنبيهات ✓") : L("بلا تنبيهات")}
              {p.field_ids.length ? ` — ${p.field_ids.map((id) => fields.find((f) => f.id === id)?.name ?? '').filter(Boolean).join('، ')}` : ''}
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => ban(p)}>{p.banned ? L("رفع الحظر") : L("حظر")}</Button>
        </div>
      ))}
    </>
  );
}

// ───────── نتائج التجمّعات ─────────
export function ResultsSection() {
  const [fields, setFields] = useState<Field[]>([]);
  const [list, setList] = useState<Gathering[]>([]);
  const [res, setRes] = useState<Record<string, { player_name: string; kind: string }[]>>({});
  useEffect(() => {
    Promise.all([
      db.from('football_fields').select('id, name, requires_housing'),
      db.from('football_gatherings').select('id, field_id, gathering_time, status, shift_group, announced_at, max_players').order('gathering_time', { ascending: false }).limit(10),
    ]).then(([f, g]) => { setFields((f.data ?? []) as Field[]); setList((g.data ?? []) as Gathering[]); });
  }, []);
  const show = async (g: Gathering) => {
    const { data, error } = await db.rpc('admin_gathering_results', { _gid: g.id });
    if (error) { toast.error(L("تعذّر جلب النتائج")); return; }
    setRes((r) => ({ ...r, [g.id]: (data ?? []) as { player_name: string; kind: string }[] }));
  };
  const LABEL: Record<string, string> = { joined: L("انضمّ"), coming: L("في الطريق"), arrived: L("وصل"), cant: L("اعتذر") };
  if (!list.length) return <div className="text-sm text-muted-foreground">{L("لا توجد تجمّعات بعد.")}</div>;
  return (
    <>
      {list.map((g) => (
        <div key={g.id} className="space-y-1 rounded-xl border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm">
              <div className="font-semibold">{fields.find((f) => f.id === g.field_id)?.name} — {g.shift_group ? L("مجموعة {0}", g.shift_group) : L("كل المجموعات")}</div>
              <div className="text-xs text-muted-foreground">{fmt(g.gathering_time)} — {g.status === 'active' ? L("نشط") : g.status === 'cancelled' ? L("ملغى") : L("منتهٍ")}{g.announced_at ? L(" — أُرسل التنبيه") : ''}</div>
            </div>
            <Button size="sm" variant="outline" onClick={() => show(g)}>{L("النتائج")}</Button>
          </div>
          {res[g.id] && (
            res[g.id].length === 0 ? <div className="text-xs text-muted-foreground">{L("لم يردّ أحد بعد.")}</div> : (
              <ul className="text-xs">{res[g.id].map((r, i) => <li key={i}>{r.player_name} — {LABEL[r.kind] ?? r.kind}</li>)}</ul>
            )
          )}
        </div>
      ))}
    </>
  );
}

// ───────── الأعياد والمناسبات للجميع (تغذّي التقويم و«العداد») ─────────
const HOLIDAY_TYPES: { id: string; label: string }[] = [
  { id: 'eid_fitr', label: L("عيد الفطر") },
  { id: 'eid_adha', label: L("عيد الأضحى") },
  { id: 'national_day', label: L("اليوم الوطني") },
  { id: 'founding_day', label: L("يوم التأسيس") },
  { id: 'ramadan', label: L("رمضان") },
  { id: 'school', label: L("إجازة مدرسية") },
  { id: 'citizen_account', label: L("حساب المواطن") },
  { id: 'occasion', label: L("مناسبة") },
  { id: 'national', label: L("عطلة رسمية أخرى") },
];
const typeLabel = (t: string) => HOLIDAY_TYPES.find((x) => x.id === t)?.label ?? t;

export function HolidaysSection() {
  const [list, setList] = useState<Holiday[]>([]);
  const [year, setYear] = useState(new Date().getFullYear() + 1);
  const [type, setType] = useState('occasion');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const load = useCallback(async () => {
    const { data } = await db.from('public_holidays').select('id, title, start_date, end_date, is_active, type, note').gte('start_date', `${year}-01-01`).lte('start_date', `${year}-12-31`).order('start_date', { ascending: true }).limit(200);
    setList((data ?? []) as Holiday[]);
  }, [year]);
  useEffect(() => { void load(); }, [load]);
  const add = async () => {
    const { error } = await db.from('public_holidays').insert({ title: title.trim(), start_date: start, end_date: end || start, type, note: note.trim() || null, is_active: true });
    if (error) { toast.error(L("تعذّرت الإضافة")); return; }
    setTitle(''); setStart(''); setEnd(''); setNote(''); toast.success(L("أُضيفت وتصل كل المستخدمين")); void load();
  };
  const remove = async (h: Holiday) => {
    if (!window.confirm(L("حذف «{0}»؟", h.title))) return;
    const { error } = await db.from('public_holidays').delete().eq('id', h.id);
    if (error) { toast.error(L("تعذّر الحذف")); return; }
    void load();
  };
  const shiftYear = (d: string, n: number) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`;
  const copyYear = async () => {
    const y = year - 1;
    const { data } = await db.from('public_holidays').select('title, start_date, end_date, type, note').gte('start_date', `${y}-01-01`).lte('start_date', `${y}-12-31`);
    const rows = ((data ?? []) as { title: string; start_date: string; end_date: string; type: string; note: string | null }[])
      .map((h) => ({ title: h.title, start_date: shiftYear(h.start_date, 1), end_date: shiftYear(h.end_date, 1), type: h.type, note: h.note, is_active: true }));
    if (!rows.length) { toast.error(L("لا شيء مسجّل في {0}", y)); return; }
    if (list.length && !window.confirm(L("في {0} {1} بنداً أصلاً، وسيتكرر ما يتطابق. متابعة؟", year, list.length))) return;
    if (!window.confirm(L("نسخ {0} بنداً من {1} إلى {2}؟ راجع التواريخ بعدها (الأعياد الهجرية تتغيّر).", rows.length, y, year))) return;
    const { error } = await db.from('public_holidays').insert(rows);
    if (error) { toast.error(L("تعذّر النسخ")); return; }
    toast.success(L("نُسخ {0} بنداً", rows.length)); void load();
  };
  return (
    <>
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={() => setYear((y) => y - 1)} aria-label={L("السنة السابقة")}>‹</Button>
        <span data-testid="holiday-year" className="font-bold">{year}</span>
        <Button variant="outline" size="sm" onClick={() => setYear((y) => y + 1)} aria-label={L("السنة التالية")}>›</Button>
      </div>
      <Button variant="outline" size="sm" data-testid="holiday-copy" onClick={copyYear}>{L("انسخ بنود")}{' '}{year - 1}{' '}{L("إلى")}{' '}{year}</Button>
      <p className="text-xs text-muted-foreground">{L("تظهر لكل المستخدمين في تقويمهم وفي «العداد».")}</p>
      {list.length === 0 && <div className="rounded-lg border border-dashed border-red-400 p-3 text-sm text-red-500">{L("لا شيء مسجّل في")}{' '}{year}{' '}{L("— أضف أو انسخ.")}</div>}
      {list.map((h) => (
        <div key={h.id} className="flex items-start justify-between gap-2 rounded-lg border border-border p-2 text-sm">
          <span className="min-w-0">
            <span className="block font-semibold">{h.title} <span className="text-[11px] font-normal text-muted-foreground">· {typeLabel(h.type ?? '')}</span></span>
            <span className="block text-xs text-muted-foreground">{h.start_date}{h.end_date !== h.start_date ? ` → ${h.end_date}` : ''}</span>
            {h.note && <span className="block text-xs">{h.note}</span>}
          </span>
          <button onClick={() => remove(h)} className="shrink-0 text-xs text-destructive">{L("حذف")}</button>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
        <select data-testid="holiday-type" aria-label={L("النوع")} className="col-span-2 h-10 rounded-md border border-input bg-background px-3 text-sm" value={type} onChange={(e) => setType(e.target.value)}>
          {HOLIDAY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <Input className="col-span-2" data-testid="holiday-title" placeholder={L("الاسم")} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input type="date" aria-label={isEN ? 'From' : 'من'} value={start} onChange={(e) => setStart(e.target.value)} />
        <Input type="date" aria-label={L("إلى")} value={end} onChange={(e) => setEnd(e.target.value)} />
        <Input className="col-span-2" data-testid="holiday-note" placeholder={L("المهام أو الملاحظة (اختياري)")} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button className="col-span-2" data-testid="holiday-add" disabled={!title.trim() || !start} onClick={add}>{L("إضافة وإرسال للجميع")}</Button>
      </div>
    </>
  );
}

export function ShiftOffsetsSection() {
  const [rows, setRows] = useState<{ id: string; group_name: string; offset_days: number }[]>([]);
  const load = useCallback(async () => {
    const { data } = await db.from('shift_settings').select('id, group_name, offset_days').order('group_name');
    setRows((data ?? []) as { id: string; group_name: string; offset_days: number }[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async (r: { id: string; offset_days: number }) => {
    const { error } = await db.from('shift_settings').update({ offset_days: r.offset_days }).eq('id', r.id);
    if (error) toast.error(L("تعذّر الحفظ")); else toast.success(L("حُفظ"));
  };
  return (
    <>
      <p className="text-xs text-muted-foreground">{L("إزاحة بداية دورة كل مجموعة بالأيام. تغيير خاطئ يغيّر جداول كل المستخدمين.")}</p>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-2 text-sm">
          <span className="w-20">{L("مجموعة")}{' '}{r.group_name}</span>
          <Input type="number" className="w-24" value={r.offset_days}
            onChange={(e) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, offset_days: Number(e.target.value) } : x))} />
          <Button size="sm" variant="outline" onClick={() => save(r)}>{L("حفظ")}</Button>
        </div>
      ))}
    </>
  );
}
