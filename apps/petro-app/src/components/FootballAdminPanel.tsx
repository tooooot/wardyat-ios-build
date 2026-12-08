import { LOCALE, L, DIR } from '@/i18n/L';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth, type ShiftGroupId } from '@/contexts/AuthContext';
import { TeamManager } from '@/components/TeamManager';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Field { id: string; name: string }
interface G { id: string; field_id: string; gathering_time: string; max_players: number | null; status: string; shift_group: ShiftGroupId | null; announced_at: string | null }
interface Slot { slot_at: string; available_count: number; push_count: number }
const GROUPS: ShiftGroupId[] = ['A', 'B', 'C', 'D'];
interface Preview { available: number; withPush: number }

const riyadh = (d: string, t: string) => new Date(`${d}T${t}:00+03:00`);
const dayStr = (offset: number) => new Date(Date.now() + 3 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const fmt = (iso: string) => new Date(iso).toLocaleString(LOCALE, { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });

/**
 * للمدير وكابتن الملعب فقط (تظهر من الدور لا من كلمة سر): إنشاء تجمّع وإرسال التنبيه للمتاحين وقت اللعب.
 * الحماية الحقيقية في القاعدة: RLS يسمح بإدراج التجمّع لكابتن ذلك الملعب أو الأدمن، والدالة تتحقق من الدور.
 */
export function FootballAdminPanel({ fields, onChanged, openSignal = 0 }: { fields: Field[]; onChanged?: () => void; openSignal?: number }) {
  const { isAdmin, isCaptainOf, isLead, roles } = useAuth();
  const mine = useMemo(() => fields.filter((f) => isAdmin || isCaptainOf(f.id)), [fields, isAdmin, isCaptainOf]);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openSignal > 0) setOpen(true); }, [openSignal]);
  const [fieldId, setFieldId] = useState('');
  const [day, setDay] = useState(0);
  const [time, setTime] = useState('16:00');
  const [max, setMax] = useState(20);
  const [group, setGroup] = useState<ShiftGroupId | 'all'>('all');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<G[]>([]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [previews, setPreviews] = useState<Record<string, Preview | 'err'>>({});

  useEffect(() => { if (!fieldId && mine[0]) setFieldId(mine[0].id); }, [mine, fieldId]);

  // المجموعات التي يحق له إنشاء تجمّع لها في الملعب المختار («all» لمن نطاقه كل المجموعات)
  const allowed = useMemo<(ShiftGroupId | 'all')[]>(() => {
    if (isAdmin) return ['all', ...GROUPS];
    const rs = roles.filter((r) => (r.role === 'captain' || r.role === 'lead_captain') && (r.field_id === null || r.field_id === fieldId));
    if (rs.some((r) => r.shift_group === null)) return ['all', ...GROUPS];
    return [...new Set(rs.map((r) => r.shift_group as ShiftGroupId))];
  }, [isAdmin, roles, fieldId]);
  useEffect(() => { if (allowed.length && !allowed.includes(group)) setGroup(allowed[0]); }, [allowed, group]);

  const load = useCallback(async () => {
    if (!mine.length) return;
    const { data } = await supabase.from('football_gatherings').select('id, field_id, gathering_time, max_players, status, shift_group, announced_at')
      .in('field_id', mine.map((f) => f.id)).eq('status', 'active')
      .gte('gathering_time', new Date().toISOString()).order('gathering_time');
    setList(((data ?? []) as G[]).filter((g) => isCaptainOf(g.field_id, g.shift_group)));
  }, [mine, isCaptainOf]);
  useEffect(() => { if (open) void load(); }, [open, load]);

  const loadSlots = useCallback(async () => {
    if (!fieldId) return;
    setSlots(null);
    const { data, error } = await (supabase as any).rpc('football_suggest_times', { p_field_id: fieldId, p_group: group === 'all' ? null : group, p_count: 3 });
    setSlots(error ? [] : ((data ?? []) as Slot[]));
  }, [fieldId, group]);
  useEffect(() => { if (open) void loadSlots(); }, [open, loadSlots]);

  const nameOf = (id: string) => fields.find((f) => f.id === id)?.name ?? L("ملعب");
  const groupLabel = (g: ShiftGroupId | 'all' | null) => (g && g !== 'all' ? L("مجموعة {0}", g) : L("كل المجموعات"));

  async function preview(g: G) {
    const { data, error } = await supabase.functions.invoke('football-dispatch', { body: { mode: 'preview', gathering_id: g.id, at: g.gathering_time } });
    setPreviews((p) => ({ ...p, [g.id]: error || !data ? 'err' : (data as Preview) }));
  }

  async function create(slotAt?: string, andSend = false) {
    if (!fieldId) { toast.error(L("اختر الملعب")); return; }
    const at = slotAt ? new Date(slotAt) : riyadh(dayStr(day), time);
    if (isNaN(at.getTime()) || at.getTime() < Date.now() + 60_000) { toast.error(L("اختر وقتاً قادماً")); return; }
    setBusy(true);
    const { data, error } = await supabase.from('football_gatherings').insert({
      field_id: fieldId, shift_type: 'auto', gathering_time: at.toISOString(), expires_at: at.toISOString(),
      created_by: isAdmin ? 'المدير' : isLead ? 'الكابتن الرئيسي' : 'الكابتن', status: 'active', max_players: max, is_full: false,
      shift_group: group === 'all' ? null : group,
    }).select('id, field_id, gathering_time, max_players, status, shift_group, announced_at').single();
    setBusy(false);
    if (error || !data) { toast.error(L("تعذّر إنشاء التجمّع (الصلاحية)")); return; }
    await load(); onChanged?.();
    if (andSend) { await send(data as G, false, true); return; }
    toast.success(L("أُنشئ التجمّع. راجع عدد المتاحين ثم أرسل التنبيه."));
    void preview(data as G);
  }

  async function send(g: G, remind = false, skipConfirm = false) {
    if (!skipConfirm && !window.confirm(remind ? L("تذكير من لم يردّ بعد؟") : L("إرسال تنبيه تجمّع {0} للمتاحين الآن؟", nameOf(g.field_id)))) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('football-dispatch', { body: { mode: 'announce', gathering_id: g.id, at: g.gathering_time, only_unresponded: remind } });
    setBusy(false);
    if (error || !data) { toast.error(error && /already/.test(String((error as { message?: string }).message)) ? L("أُرسل التنبيه سابقاً، استعمل «ذكّر من لم يردّ»") : L("تعذّر الإرسال")); await load(); return; }
    const r = data as { sent: number; available: number; noPush: number };
    toast.success(L("أُرسل لـ {0} من {1} متاح{2}", r.sent, r.available, r.noPush ? L(" ({0} بلا تنبيهات مفعّلة)", r.noPush) : ''));
    await load();
  }

  async function cancel(g: G) {
    if (!window.confirm(L("إلغاء هذا التجمّع؟"))) return;
    const { error } = await supabase.from('football_gatherings').update({ status: 'cancelled' }).eq('id', g.id);
    if (error) { toast.error(L("تعذّر الإلغاء")); return; }
    await load(); onChanged?.();
  }

  if (!mine.length) return null;

  return (
    <div data-testid="football-admin" dir={DIR} className="rounded-2xl border border-orange-400/40 bg-card">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-start">
        <span className="font-bold text-foreground">🛡️ {isAdmin ? L("لوحة المدير") : isLead ? L("لوحة الكابتن الرئيسي") : L("لوحة الكابتن")}{' '}{L("— إنشاء تجمّع")}</span>
        <span className="text-xs text-muted-foreground">{open ? L("إخفاء") : L("فتح")}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-border p-4">
          <div data-testid="suggest-times" className="space-y-2 rounded-xl border border-border bg-secondary/30 p-3">
            <div className="text-xs font-semibold text-muted-foreground">{L("أفضل الأوقات لـ")}{' '}{nameOf(fieldId)} — {groupLabel(group)}</div>
            {slots === null && <div className="text-xs text-muted-foreground">{L("جارٍ الحساب…")}</div>}
            {slots !== null && slots.length === 0 && <div className="text-xs text-muted-foreground">{L("لا يوجد وقت يتوفر فيه متاحون حسب الجداول الحالية.")}</div>}
            {(slots ?? []).map((sl, i) => (
              <div key={sl.slot_at} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-2">
                <div className="text-sm">
                  <div className="font-semibold">{i === 0 ? '⭐ ' : ''}{fmt(sl.slot_at)}</div>
                  <div className="text-xs text-muted-foreground">{sl.available_count}{' '}{L("متاح —")}{' '}{sl.push_count}{' '}{L("سيصلهم التنبيه")}</div>
                </div>
                <div className="flex flex-col gap-1">
                  <Button size="sm" data-testid="slot-create-send" disabled={busy} onClick={() => create(sl.slot_at, true)}>{L("أنشئ وأرسل التنبيه")}</Button>
                  <button className="text-[11px] text-muted-foreground underline" disabled={busy} onClick={() => create(sl.slot_at)}>{L("إنشاء فقط")}</button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select aria-label={L("الملعب")} value={fieldId} onChange={(e) => setFieldId(e.target.value)} className="col-span-2 rounded-lg border border-border bg-background p-2 text-sm">
              {mine.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <select aria-label={L("المجموعة")} value={group} onChange={(e) => setGroup(e.target.value as ShiftGroupId | 'all')} className="col-span-2 rounded-lg border border-border bg-background p-2 text-sm">
              {allowed.map((g) => <option key={g} value={g}>{groupLabel(g)}</option>)}
            </select>
            <select aria-label={L("اليوم")} value={day} onChange={(e) => setDay(Number(e.target.value))} className="rounded-lg border border-border bg-background p-2 text-sm">
              <option value={0}>{L("اليوم")}</option><option value={1}>{L("غداً")}</option>
            </select>
            <Input aria-label={L("الوقت")} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            <label className="col-span-2 flex items-center justify-between text-sm">{L("أقصى عدد لاعبين")}
              <Input aria-label={L("العدد")} type="number" min={2} max={40} value={max} onChange={(e) => setMax(Math.max(2, Math.min(40, Number(e.target.value) || 20)))} className="w-24" />
            </label>
          </div>
          <Button data-testid="gathering-create" className="w-full" disabled={busy} onClick={() => create()}>{L("إنشاء التجمّع")}</Button>

          {isLead && !isAdmin && <TeamManager leadMode />}

          {list.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-semibold text-muted-foreground">{L("تجمّعات قادمة")}</div>
              {list.map((g) => {
                const p = previews[g.id];
                return (
                  <div key={g.id} className="space-y-2 rounded-xl border border-border p-3">
                    <div className="text-sm font-semibold">{nameOf(g.field_id)} — {groupLabel(g.shift_group)} — {fmt(g.gathering_time)}</div>
                    <div className="text-xs text-muted-foreground">
                      {p === 'err' ? L("تعذّر حساب المتاحين") : p ? L("متاحون وقت اللعب: {0} — منهم بتنبيهات مفعّلة: {1}", p.available, p.withPush) : (
                        <button className="underline" onClick={() => preview(g)}>{L("احسب المتاحين وقت اللعب")}</button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {g.announced_at ? (
                        <Button size="sm" variant="secondary" className="flex-1" disabled={busy} onClick={() => send(g, true)}>{L("ذكّر من لم يردّ")}</Button>
                      ) : (
                        <Button size="sm" className="flex-1" disabled={busy} onClick={() => send(g)}>{L("أرسل التنبيه للمتاحين")}</Button>
                      )}
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => cancel(g)}>{L("إلغاء")}</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
