import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Share2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';

export type Role = 'admin' | 'moderator' | 'captain' | 'lead_captain' | 'calendar_editor' | 'payroll_editor';
export interface RoleRow { role: Role; field_id: string | null; field_name: string | null; shift_group: string | null }
export interface Person { user_id: string; display_name: string | null; email: string; provider: string | null; roles: RoleRow[] }
interface FieldRow { id: string; name: string }

const db = supabase as any;
const GROUPS = ['A', 'B', 'C', 'D'];
const PLAY_URL = 'https://play.google.com/store/apps/details?id=net.wardyat.petro';
const APPLE_URL = 'https://apps.apple.com/sa/app/petro-shifts/id6818854174';

export const ROLE_NAME: Record<Role, string> = { admin: 'مدير', moderator: 'مُدخِل بيانات', captain: 'كابتن وردية', lead_captain: 'كابتن رئيسي', calendar_editor: 'محرر المواعيد', payroll_editor: 'محرر الرواتب' };
/** سطر واحد يشرح كل دور قبل منحه */
const ROLE_HINT: Record<Role, string> = {
  captain: 'ينشئ التجمّعات لمجموعته',
  lead_captain: 'يصرّح لكباتن الورديات في ملعبه',
  calendar_editor: 'الأعياد والعطل وإزاحة الورديات',
  payroll_editor: 'العمل الإضافي والبدلات ومواعيد الراتب',
  moderator: 'يضيف المواعيد فقط',
  admin: 'كل الصلاحيات، ويستطيع تعيين غيره',
};
const ROLE_ORDER: Role[] = ['captain', 'lead_captain', 'calendar_editor', 'payroll_editor', 'moderator', 'admin'];

export const chipText = (r: { role: Role; field_name: string | null; shift_group: string | null }) =>
  [ROLE_NAME[r.role], r.field_name, r.role === 'captain' ? (r.shift_group ? `مجموعة ${r.shift_group}` : 'كل المجموعات') : null].filter(Boolean).join(' · ');

function useFields() {
  const [fields, setFields] = useState<FieldRow[]>([]);
  useEffect(() => { db.from('football_fields').select('id, name').then((r: any) => setFields((r.data ?? []) as FieldRow[])); }, []);
  return fields;
}

/** الصفحة 1: قائمة واحدة بالمسجّلين؛ اللمس يفتح صفحة الشخص */
export function PeopleList({ onOpen, onInvite, reloadKey }: { onOpen: (p: Person) => void; onInvite: () => void; reloadKey: number }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [q, setQ] = useState('');
  const load = useCallback(async () => {
    const d = await db.rpc('team_directory');
    if (d.error) { toast.error('تعذّر تحميل المسجّلين'); setPeople([]); return; }
    setPeople((d.data ?? []) as Person[]);
  }, []);
  useEffect(() => { void load(); }, [load, reloadKey]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const l = people ?? [];
    return (t ? l.filter((p) => p.email.toLowerCase().includes(t) || (p.display_name ?? '').toLowerCase().includes(t)) : l)
      .slice().sort((a, b) => b.roles.length - a.roles.length);
  }, [people, q]);
  return (
    <div data-testid="people-list" className="space-y-3">
      <button data-testid="invite-open" onClick={onInvite} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground">دعوة شخص جديد</button>
      <Input placeholder="ابحث بالاسم أو الإيميل" value={q} onChange={(e) => setQ(e.target.value)} />
      {people === null && <p className="text-xs text-muted-foreground">أجهّز القائمة…</p>}
      {people && shown.length === 0 && <p className="text-xs text-muted-foreground">لا أحد مطابق.</p>}
      <div className="space-y-2">
        {shown.map((p) => (
          <button key={p.user_id} data-testid="person-card" onClick={() => onOpen(p)} className="flex w-full items-center gap-2 rounded-xl border border-border bg-card p-3 text-right">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-foreground">{p.display_name || 'بدون اسم'}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{p.roles.length ? p.roles.map(chipText).join(' ، ') : 'لاعب عادي'}</span>
            </span>
            <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** الصفحة 2: كل ما يخص الشخص: أدواره وسحبها وإضافة دور */
export function PersonPage({ person, onChanged, onAddRole }: { person: Person; onChanged: () => void; onAddRole: () => void }) {
  const revoke = async (r: RoleRow) => {
    if (!window.confirm(`سحب دور «${chipText(r)}» من ${person.display_name || person.email}؟`)) return;
    const { error } = await db.rpc('revoke_role_from_user', { _uid: person.user_id, _role: r.role, _field_id: r.field_id, _group: r.shift_group });
    if (error) { toast.error(error.message.includes('own admin') ? 'لا يمكنك سحب صلاحيتك أنت' : 'تعذّر السحب'); return; }
    toast.success('سُحب الدور');
    onChanged();
  };
  return (
    <div data-testid="person-page" className="space-y-3">
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="text-base font-bold text-foreground">{person.display_name || 'بدون اسم'}</div>
        <div dir="ltr" className="truncate text-right text-xs text-muted-foreground">{person.email}</div>
      </div>
      <div className="space-y-2">
        <div className="text-xs font-semibold text-muted-foreground">أدواره</div>
        {person.roles.length === 0 && <p className="text-sm text-muted-foreground">لاعب عادي، بلا أدوار.</p>}
        {person.roles.map((r) => (
          <div key={`${r.role}${r.field_id}${r.shift_group}`} className="flex items-center gap-2 rounded-xl border border-border bg-card p-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{chipText(r)}</span>
              <span className="block text-[11px] text-muted-foreground">{ROLE_HINT[r.role]}</span>
            </span>
            <button aria-label="سحب الدور" onClick={() => revoke(r)} className="rounded-lg border border-border p-2 text-destructive"><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <button data-testid="add-role" onClick={onAddRole} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground">إضافة دور</button>
    </div>
  );
}

/** اختيار الدور: شاشة واحدة، سطر يشرح كل دور. person = منح لمسجّل، وإلا دعوة بإيميل */
export function RolePicker({ person, leadMode, onDone }: { person?: Person; leadMode?: boolean; onDone: (invitedEmail?: string, roleLabel?: string) => void }) {
  const fields = useFields();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('captain');
  const [fieldId, setFieldId] = useState('');
  const [group, setGroup] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!fieldId && fields[0]) setFieldId(fields[0].id); }, [fields, fieldId]);
  const roles = ROLE_ORDER.filter((r) => !leadMode || r === 'captain');
  const needsField = role === 'captain' || role === 'lead_captain';
  const emailOk = !!person || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const ok = emailOk && (!needsField || !!fieldId);

  const submit = async () => {
    if (role === 'admin' && !window.confirm('دور «مدير» يعطي كل الصلاحيات ويستطيع تعيين غيره. متأكد؟')) return;
    setBusy(true);
    let error: any;
    if (person) {
      ({ error } = await db.rpc('grant_role_to_user', { _uid: person.user_id, _role: role, _field_id: needsField ? fieldId : null, _group: role === 'captain' && group ? group : null }));
    } else if (role === 'captain') {
      ({ error } = await db.rpc('grant_shift_captain_by_email', { _email: email.trim(), _field_id: fieldId, _group: group || null }));
    } else if (role === 'lead_captain') {
      ({ error } = await db.rpc('grant_lead_captain_by_email', { _email: email.trim(), _field_id: fieldId }));
    } else {
      ({ error } = await db.rpc('grant_role_by_email', { _email: email.trim(), _role: role }));
    }
    setBusy(false);
    if (error) { toast.error('تعذّر التعيين'); return; }
    toast.success(person ? 'أُضيف الدور' : 'سُجّلت الدعوة');
    onDone(person ? undefined : email.trim(), ROLE_NAME[role]);
  };

  return (
    <div data-testid="role-picker" className="space-y-3">
      {!person && (
        <div className="space-y-1">
          <div className="text-xs font-semibold text-muted-foreground">إيميل الشخص (نفس إيميل Google أو Apple الذي يدخل به)</div>
          <Input dir="ltr" type="email" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      )}
      <div className="space-y-2">
        {roles.map((r) => (
          <button key={r} onClick={() => setRole(r)} className={`flex w-full items-center gap-2 rounded-xl border p-3 text-right ${role === r ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}>
            <span className="min-w-0 flex-1">
              <span className={`block text-sm font-bold ${role === r ? 'text-primary' : 'text-foreground'}`}>{ROLE_NAME[r]}</span>
              <span className="block text-[11px] text-muted-foreground">{ROLE_HINT[r]}</span>
            </span>
          </button>
        ))}
      </div>
      {needsField && (
        <select aria-label="الملعب" value={fieldId} onChange={(e) => setFieldId(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm">
          {fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      )}
      {role === 'captain' && (
        <select aria-label="المجموعة" value={group} onChange={(e) => setGroup(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm">
          <option value="">كل المجموعات</option>
          {GROUPS.map((g) => <option key={g} value={g}>مجموعة {g}</option>)}
        </select>
      )}
      <button data-testid="role-confirm" disabled={!ok || busy} onClick={submit} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">
        {busy ? 'جارٍ الحفظ…' : person ? 'منح الدور' : 'تسجيل الدعوة'}
      </button>
    </div>
  );
}

/** بعد تسجيل الدعوة: رسالة جاهزة بروابط التحميل، تُرسل يدوياً (مشاركة أو نسخ) */
export function InviteShare({ email, roleLabel, onDone }: { email: string; roleLabel: string; onDone: () => void }) {
  const text = `دعوة لإدارة «ورديات بترو» بدور: ${roleLabel}\n\nحمّل التطبيق:\nأندرويد: ${PLAY_URL}\nآيفون: ${APPLE_URL}\n\nادخل بنفس الإيميل: ${email}\nيصلك الدور تلقائياً عند أول دخول.`;
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast.success('نُسخت الرسالة');
    } catch { /* ألغى المشاركة */ }
  };
  return (
    <div data-testid="invite-share" className="space-y-3">
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm leading-relaxed">
        سُجّل الدور لـ <span dir="ltr" className="font-semibold">{email}</span>. يصله تلقائياً عند أول دخول بهذا الإيميل. أرسل له الرسالة ليحمّل التطبيق إن لم يكن عنده:
      </div>
      <pre className="whitespace-pre-wrap rounded-xl border border-border bg-card p-3 text-xs leading-relaxed text-muted-foreground">{text}</pre>
      <button onClick={share} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground"><Share2 className="h-4 w-4" />إرسال الدعوة</button>
      <button onClick={onDone} className="w-full rounded-xl border border-border py-3 text-sm font-semibold">تم</button>
    </div>
  );
}
