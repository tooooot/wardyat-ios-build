import { L, LOCALE } from '@/i18n/L';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';

type Role = 'admin' | 'moderator' | 'captain' | 'lead_captain' | 'calendar_editor' | 'payroll_editor';
interface RoleRow { role: Role; field_id: string | null; field_name: string | null; shift_group: string | null }
interface Person { user_id: string; display_name: string | null; email: string; provider: string | null; roles: RoleRow[] }
interface AuditRow { at: string; action: 'grant' | 'revoke'; actor_email: string | null; target_email: string | null; role: Role; field_name: string | null; shift_group: string | null }
interface FieldRow { id: string; name: string }

const GROUPS = ['A', 'B', 'C', 'D'];
const ROLE_NAME: Record<Role, string> = { admin: L("مدير"), moderator: L("مُدخِل بيانات"), captain: L("كابتن وردية"), lead_captain: L("كابتن رئيسي"), calendar_editor: L("محرر المواعيد"), payroll_editor: L("محرر الرواتب") };

const chipText = (r: { role: Role; field_name: string | null; shift_group: string | null }) =>
  [ROLE_NAME[r.role], r.field_name, r.role === 'captain' ? (r.shift_group ? L("مجموعة {0}", r.shift_group) : L("كل المجموعات")) : null].filter(Boolean).join(' · ');

/** للمدير: كل المسجّلين بأدوارهم؛ منح دور إضافي بالاختيار دون كتابة بريد، وسجل آخر التغييرات */
export function TeamDirectory() {
  const [people, setPeople] = useState<Person[]>([]);
  const [fields, setFields] = useState<FieldRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [role, setRole] = useState<Role>('captain');
  const [fieldId, setFieldId] = useState('');
  const [group, setGroup] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAudit, setShowAudit] = useState(false);

  const load = useCallback(async () => {
    const db = supabase as any;
    const [d, f, a] = await Promise.all([db.rpc('team_directory'), db.from('football_fields').select('id, name'), db.rpc('role_audit_recent', { _limit: 40 })]);
    if (d.error) { toast.error(L("تعذّر تحميل المسجّلين")); return; }
    setPeople((d.data ?? []) as Person[]);
    const fl = (f.data ?? []) as FieldRow[];
    setFields(fl);
    setFieldId((cur) => cur || fl[0]?.id || '');
    setAudit((a.data ?? []) as AuditRow[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? people.filter((p) => p.email.toLowerCase().includes(t) || (p.display_name ?? '').toLowerCase().includes(t)) : people;
  }, [people, q]);

  const needsField = role === 'captain' || role === 'lead_captain';

  const grant = async (p: Person) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc('grant_role_to_user', {
      _uid: p.user_id, _role: role, _field_id: needsField ? fieldId : null, _group: role === 'captain' && group ? group : null,
    });
    setBusy(false);
    if (error) { toast.error(L("تعذّر المنح")); return; }
    toast.success(L("أُضيف الدور"));
    setOpen(null);
    load();
  };

  const revoke = async (p: Person, r: RoleRow) => {
    if (!window.confirm(L("سحب دور «{0}» من {1}؟", chipText(r), p.display_name || p.email))) return;
    const { error } = await (supabase as any).rpc('revoke_role_from_user', { _uid: p.user_id, _role: r.role, _field_id: r.field_id, _group: r.shift_group });
    if (error) { toast.error(error.message.includes('own admin') ? L("لا يمكنك سحب صلاحيتك أنت") : L("تعذّر السحب")); return; }
    load();
  };

  return (
    <div data-testid="team-directory" className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold text-foreground">{L("المسجّلون في التطبيق (")}{people.length})</h3>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {L("يظهر هنا كل من دخل التطبيق بحسابه. اختر الشخص ثم «إضافة دور»؛ يمكن أن يحمل أكثر من دور (مثل كابتن مجموعة B ومُدخِل بيانات) ولا يُسحب الباقي عند إضافة دور.")}
      </p>
      <Input placeholder={L("ابحث بالاسم أو الإيميل")} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="space-y-2">
        {shown.length === 0 && <p className="text-xs text-muted-foreground">{L("لا يوجد مسجّلون مطابقون. من لم يدخل بعد: ادعُه بإيميله من الأسفل.")}</p>}
        {shown.map((p) => (
          <div key={p.user_id} data-testid="person-card" className="rounded-lg border border-border p-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{p.display_name || L("بدون اسم")}</div>
                <div dir="ltr" className="truncate text-right text-[11px] text-muted-foreground">{p.email}</div>
              </div>
              <button aria-label={L("إضافة دور")} onClick={() => setOpen(open === p.user_id ? null : p.user_id)}
                className="flex shrink-0 items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs"><Plus className="h-3 w-3" />{L("دور")}</button>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {p.roles.length === 0 && <span className="text-[11px] text-muted-foreground">{L("لاعب عادي")}</span>}
              {p.roles.map((r) => (
                <span key={`${r.role}${r.field_id}${r.shift_group}`} className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
                  {chipText(r)}
                  <button aria-label={L("سحب الدور")} onClick={() => revoke(p, r)}><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
            {open === p.user_id && (
              <div className="mt-2 space-y-2 border-t border-border pt-2">
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(ROLE_NAME) as Role[]).map((r) => (
                    <button key={r} onClick={() => setRole(r)}
                      className={`rounded-lg border px-2 py-1.5 text-xs ${role === r ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>{ROLE_NAME[r]}</button>
                  ))}
                </div>
                {needsField && (
                  <select aria-label={L("الملعب")} value={fieldId} onChange={(e) => setFieldId(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm">
                    {fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                )}
                {role === 'captain' && (
                  <select aria-label={L("المجموعة")} value={group} onChange={(e) => setGroup(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm">
                    <option value="">{L("كل المجموعات")}</option>
                    {GROUPS.map((g) => <option key={g} value={g}>{L("مجموعة")}{' '}{g}</option>)}
                  </select>
                )}
                <button data-testid="grant-role" disabled={busy || (needsField && !fieldId)} onClick={() => grant(p)}
                  className="w-full rounded-lg bg-primary py-2 text-sm text-primary-foreground disabled:opacity-50">{busy ? L("جارٍ المنح…") : L("منح الدور")}</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <button onClick={() => setShowAudit((v) => !v)} className="text-xs text-muted-foreground underline">{showAudit ? L("إخفاء سجل التغييرات") : L("عرض سجل التغييرات")}</button>
      {showAudit && (
        <div data-testid="audit-log" className="space-y-1">
          {audit.length === 0 && <p className="text-xs text-muted-foreground">{L("لا تغييرات بعد.")}</p>}
          {audit.map((a, i) => (
            <div key={i} className="rounded border border-border p-1.5 text-[11px] leading-relaxed">
              <span className={a.action === 'grant' ? 'text-emerald-600' : 'text-destructive'}>{a.action === 'grant' ? L("منح") : L("سحب")}</span>
              {' '}{chipText(a)} — <span dir="ltr">{a.target_email ?? '—'}</span>
              <div className="text-muted-foreground">{L("بواسطة")}{' '}{a.actor_email ?? L("النظام (دعوة عند أول دخول)")} · {new Date(a.at).toLocaleString(LOCALE)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
