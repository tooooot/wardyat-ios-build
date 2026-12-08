import { L } from '@/i18n/L';
import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { TeamDirectory } from '@/components/TeamDirectory';

type Role = 'admin' | 'moderator' | 'captain' | 'lead_captain' | 'calendar_editor' | 'payroll_editor';
interface Holder { email: string; role: Role; active: boolean; fieldId?: string; fieldName?: string; group?: string | null }
const GROUPS = ['A', 'B', 'C', 'D'];
interface FieldRow { id: string; name: string }

const ROLE_LABEL: Record<Role, string> = { admin: L("مدير (كل الصلاحيات)"), moderator: L("مُدخِل بيانات (يضيف المواعيد)"), captain: L("كابتن وردية (ينشئ التجمّعات لمجموعته)"), lead_captain: L("كابتن رئيسي (يصرّح لكباتن الورديات)"), calendar_editor: L("محرر المواعيد (الأعياد والعطل وإزاحة الورديات)"), payroll_editor: L("محرر الرواتب (العمل الإضافي والبدلات ومواعيد الراتب)") };

/** للمدير فقط: تعيين أشخاص بإيميلهم؛ يُمنح الدور فوراً أو عند أول دخول لهم */
/** leadMode: للكابتن الرئيسي — يعيّن كباتن ورديات فقط ضمن ملاعبه (الحماية الفعلية في القاعدة) */
export function TeamManager({ leadMode = false }: { leadMode?: boolean }) {
  const [holders, setHolders] = useState<Holder[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>(leadMode ? 'captain' : 'moderator');
  const [group, setGroup] = useState('');
  const [fields, setFields] = useState<FieldRow[]>([]);
  const [fieldId, setFieldId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [r, c, f] = await Promise.all([
      leadMode ? Promise.resolve({ data: [], error: null }) : supabase.rpc('list_role_holders'),
      (supabase as any).rpc('list_captains'),
      supabase.from('football_fields').select('id, name'),
    ]);
    if (r.error) { toast.error(L("تعذّر تحميل الفريق")); return; }
    const caps = ((c.data ?? []) as { email: string; field_id: string; field_name: string; shift_group: string | null; kind: Role; active: boolean }[])
      .map((x) => ({ email: x.email, role: x.kind, active: x.active, fieldId: x.field_id, fieldName: x.field_name, group: x.shift_group }));
    setHolders([...((r.data ?? []) as Holder[]).filter((h) => h.role !== 'captain' && h.role !== 'lead_captain'), ...caps]);
    const fl = (f.data ?? []) as FieldRow[];
    setFields(fl);
    setFieldId((cur) => cur || fl[0]?.id || '');
  }, [leadMode]);
  useEffect(() => { load(); }, [load]);

  const needsField = role === 'captain' || role === 'lead_captain';
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) && (!needsField || !!fieldId);

  const add = async () => {
    setBusy(true);
    const { error } = role === 'captain'
      ? await (supabase as any).rpc('grant_shift_captain_by_email', { _email: email.trim(), _field_id: fieldId, _group: group || null })
      : role === 'lead_captain'
        ? await (supabase as any).rpc('grant_lead_captain_by_email', { _email: email.trim(), _field_id: fieldId })
        : await supabase.rpc('grant_role_by_email', { _email: email.trim(), _role: role });
    setBusy(false);
    if (error) { toast.error(L("تعذّر التعيين")); return; }
    setEmail('');
    toast.success(L("تم التعيين"));
    load();
  };

  const remove = async (h: Holder) => {
    const { error } = h.role === 'captain'
      ? await (supabase as any).rpc('revoke_shift_captain_by_email', { _email: h.email, _field_id: h.fieldId, _group: h.group ?? null })
      : h.role === 'lead_captain'
        ? await (supabase as any).rpc('revoke_lead_captain_by_email', { _email: h.email, _field_id: h.fieldId })
        : await supabase.rpc('revoke_role_by_email', { _email: h.email, _role: h.role });
    if (error) { toast.error(error.message.includes('own admin') ? L("لا يمكنك سحب صلاحيتك أنت") : L("تعذّر السحب")); return; }
    load();
  };

  return (
    <div className="space-y-3">
    {!leadMode && <TeamDirectory />}
    <div data-testid="team-manager" className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold text-foreground">{leadMode ? L("كباتن الورديات") : L("دعوة شخص لم يسجّل بعد")}</h3>
      {!leadMode && (<>
      <p className="text-xs text-muted-foreground leading-relaxed">
        {L("اكتب إيميل الشخص (نفس إيميل Google أو Apple الذي يدخل به). يحصل على الدور تلقائياً عند دخوله، ويمكن دعوته بأكثر من دور.")}
      </p>
      <Input dir="ltr" type="email" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => !leadMode || r === 'captain').map((r) => (
          <button key={r} onClick={() => setRole(r)}
            className={`flex-1 rounded-lg border px-2 py-2 text-xs ${role === r ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
            {ROLE_LABEL[r]}
          </button>
        ))}
      </div>
      {needsField && (
        <select aria-label={L("ملعب الكابتن")} value={fieldId} onChange={(e) => setFieldId(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm">
          {fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      )}
      {role === 'captain' && (
        <select aria-label={L("مجموعة الكابتن")} value={group} onChange={(e) => setGroup(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm">
          <option value="">{L("كل المجموعات")}</option>
          {GROUPS.map((g) => <option key={g} value={g}>{L("مجموعة")}{' '}{g}</option>)}
        </select>
      )}
      <button data-testid="team-add" disabled={!valid || busy} onClick={add}
        className="w-full rounded-lg bg-primary py-2 text-sm text-primary-foreground disabled:opacity-50">
        {busy ? L("جارٍ التعيين…") : L("تعيين")}
      </button>
      </>)}
      <div className="space-y-2">
        {holders.map((h) => (
          <div key={h.email + h.role + (h.fieldId ?? '') + (h.group ?? '')} className="flex items-center justify-between rounded-lg border border-border p-2">
            <div className="min-w-0">
              <div dir="ltr" className="truncate text-sm text-right">{h.email}</div>
              <div className="text-[11px] text-muted-foreground">{ROLE_LABEL[h.role]}{h.fieldName ? ` — ${h.fieldName}` : ''}{h.group ? L(" — مجموعة {0}", h.group) : h.role === 'captain' ? L(" — كل المجموعات") : ''} · {h.active ? L("مُفعّل") : L("بانتظار أول دخول")}</div>
            </div>
            <button aria-label={L("سحب الدور")} onClick={() => remove(h)}><Trash2 className="h-4 w-4 text-destructive" /></button>
          </div>
        ))}
      </div>
    </div>
    </div>
  );
}
