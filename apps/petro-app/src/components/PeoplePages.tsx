import { L } from '@/i18n/L';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Contact, Share2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { inviteMessage, nativeContacts, pickContact, waNumber } from '@/utils/inviteLink';

export type Role = 'admin' | 'moderator' | 'captain' | 'lead_captain' | 'calendar_editor' | 'payroll_editor';
export interface RoleRow { role: Role; field_id: string | null; field_name: string | null; shift_group: string | null }
export interface Person { user_id: string; display_name: string | null; email: string; provider: string | null; roles: RoleRow[] }
interface FieldRow { id: string; name: string }

const db = supabase as any;
const GROUPS = ['A', 'B', 'C', 'D'];

export const ROLE_NAME: Record<Role, string> = { admin: L("مدير"), moderator: L("مُدخِل بيانات"), captain: L("كابتن وردية"), lead_captain: L("كابتن رئيسي"), calendar_editor: L("محرر المواعيد"), payroll_editor: L("محرر الرواتب") };
/** سطر واحد يشرح كل دور قبل منحه */
const ROLE_HINT: Record<Role, string> = {
  captain: L("ينشئ التجمّعات لمجموعته"),
  lead_captain: L("يصرّح لكباتن الورديات في ملعبه"),
  calendar_editor: L("الأعياد والعطل وإزاحة الورديات"),
  payroll_editor: L("العمل الإضافي والبدلات ومواعيد الراتب"),
  moderator: L("مواعيد الرواتب فقط (دور قديم)"),
  admin: L("كل الصلاحيات، ويستطيع تعيين غيره"),
};
const ROLE_ORDER: Role[] = ['captain', 'lead_captain', 'calendar_editor', 'payroll_editor', 'moderator', 'admin'];

export const chipText = (r: { role: Role; field_name: string | null; shift_group: string | null }) =>
  [ROLE_NAME[r.role], r.field_name, r.role === 'captain' ? (r.shift_group ? L("مجموعة {0}", r.shift_group) : L("كل المجموعات")) : null].filter(Boolean).join(' · ');

function useFields() {
  const [fields, setFields] = useState<FieldRow[]>([]);
  useEffect(() => { db.from('football_fields').select('id, name').then((r: any) => setFields((r.data ?? []) as FieldRow[])); }, []);
  return fields;
}

/** الصفحة 1: قائمة واحدة بالمسجّلين؛ اللمس يفتح صفحة الشخص */
export function PeopleList({ onOpen, onInvite, onResend, reloadKey }: { onOpen: (p: Person) => void; onInvite: () => void; onResend: (l: PendingLink) => void; reloadKey: number }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [q, setQ] = useState('');
  const load = useCallback(async () => {
    const d = await db.rpc('team_directory');
    if (d.error) { toast.error(L("تعذّر تحميل المسجّلين")); setPeople([]); return; }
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
      <button data-testid="invite-open" onClick={onInvite} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground">{L("إضافة مشرف")}</button>
      <PendingInvites reloadKey={reloadKey} onResend={onResend} />
      <Input placeholder={L("ابحث بالاسم أو الإيميل")} value={q} onChange={(e) => setQ(e.target.value)} />
      {people === null && <p className="text-xs text-muted-foreground">{L("أجهّز القائمة…")}</p>}
      {people && shown.length === 0 && <p className="text-xs text-muted-foreground">{L("لا أحد مطابق.")}</p>}
      <div className="space-y-2">
        {shown.map((p) => (
          <button key={p.user_id} data-testid="person-card" onClick={() => onOpen(p)} className="flex w-full items-center gap-2 rounded-xl border border-border bg-card p-3 text-start">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-foreground">{p.display_name || L("بدون اسم")}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{p.roles.length ? p.roles.map(chipText).join(' ، ') : L("لاعب عادي")}</span>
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
    if (!window.confirm(L("سحب دور «{0}» من {1}؟", chipText(r), person.display_name || person.email))) return;
    const { error } = await db.rpc('revoke_role_from_user', { _uid: person.user_id, _role: r.role, _field_id: r.field_id, _group: r.shift_group });
    if (error) { toast.error(error.message.includes('own admin') ? L("لا يمكنك سحب صلاحيتك أنت") : L("تعذّر السحب")); return; }
    toast.success(L("سُحب الدور"));
    onChanged();
  };
  return (
    <div data-testid="person-page" className="space-y-3">
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="text-base font-bold text-foreground">{person.display_name || L("بدون اسم")}</div>
        <div dir="ltr" className="truncate text-right text-xs text-muted-foreground">{person.email}</div>
      </div>
      <div className="space-y-2">
        <div className="text-xs font-semibold text-muted-foreground">{L("أدواره")}</div>
        {person.roles.length === 0 && <p className="text-sm text-muted-foreground">{L("لاعب عادي، بلا أدوار.")}</p>}
        {person.roles.map((r) => (
          <div key={`${r.role}${r.field_id}${r.shift_group}`} className="flex items-center gap-2 rounded-xl border border-border bg-card p-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{chipText(r)}</span>
              <span className="block text-[11px] text-muted-foreground">{ROLE_HINT[r.role]}</span>
            </span>
            <button aria-label={L("سحب الدور")} onClick={() => revoke(r)} className="rounded-lg border border-border p-2 text-destructive"><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <button data-testid="add-role" onClick={onAddRole} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground">{L("إضافة دور")}</button>
    </div>
  );
}

export interface Invitee { name: string; phone: string }

/** الخطوة ١: من المشرف؟ منتقي جهات الاتصال، أو الاسم والرقم يدوياً */
export function ContactStep({ onNext }: { onNext: (i: Invitee) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const fromContacts = async () => {
    const c = await pickContact();
    if (!c) { toast(L("لم تُختر جهة اتصال. اكتب الاسم والرقم")); return; }
    onNext(c);
  };
  const ok = name.trim().length > 0 && waNumber(phone).length >= 9;
  return (
    <div data-testid="contact-step" className="space-y-3">
      <div className="text-lg font-bold text-foreground">{L("من المشرف؟")}</div>
      {nativeContacts() && (
        <button data-testid="pick-contact" onClick={fromContacts} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground"><Contact className="h-4 w-4" />{L("من جهات الاتصال")}</button>
      )}
      <div className="text-xs text-muted-foreground">{nativeContacts() ? L("أو اكتب الاسم والرقم:") : L("اكتب الاسم والرقم:")}</div>
      <Input placeholder={L("اسمه")} value={name} onChange={(e) => setName(e.target.value)} />
      <Input dir="ltr" inputMode="tel" placeholder="05xxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <button data-testid="contact-next" disabled={!ok} onClick={() => onNext({ name: name.trim(), phone: phone.trim() })} className="w-full rounded-xl border border-border py-3 text-sm font-semibold disabled:opacity-50">{L("التالي")}</button>
    </div>
  );
}

/** اختيار الدور: شاشة واحدة، سطر يشرح كل دور. person = منح لمسجّل، وإلا رابط دعوة لـ invitee */
export function RolePicker({ person, invitee, leadMode, onDone }: { person?: Person; invitee?: Invitee; leadMode?: boolean; onDone: (token?: string, roleLabel?: string) => void }) {
  const fields = useFields();
  const [role, setRole] = useState<Role>('captain');
  const [fieldId, setFieldId] = useState('');
  const [group, setGroup] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!fieldId && fields[0]) setFieldId(fields[0].id); }, [fields, fieldId]);
  const roles = ROLE_ORDER.filter((r) => !leadMode || r === 'captain');
  const needsField = role === 'captain' || role === 'lead_captain';
  const ok = !needsField || !!fieldId;

  const submit = async () => {
    if (role === 'admin' && !window.confirm(L("دور «مدير» يعطي كل الصلاحيات ويستطيع تعيين غيره. متأكد؟"))) return;
    setBusy(true);
    if (person) {
      const { error } = await db.rpc('grant_role_to_user', { _uid: person.user_id, _role: role, _field_id: needsField ? fieldId : null, _group: role === 'captain' && group ? group : null });
      setBusy(false);
      if (error) { toast.error(L("تعذّر المنح")); return; }
      toast.success(L("أُضيف الدور"));
      onDone();
      return;
    }
    const { data, error } = await db.rpc('create_role_invite_link', { _role: role, _field_id: needsField ? fieldId : null, _group: role === 'captain' && group ? group : null, _name: invitee?.name ?? null });
    setBusy(false);
    if (error || typeof data !== 'string') { toast.error(L("تعذّر إنشاء الرابط")); return; }
    onDone(data, ROLE_NAME[role]);
  };

  return (
    <div data-testid="role-picker" className="space-y-3">
      {invitee && <div className="text-lg font-bold text-foreground">{L("ماذا يفعل")}{' '}{invitee.name}؟</div>}
      <div className="space-y-2">
        {roles.map((r) => (
          <button key={r} onClick={() => setRole(r)} className={`flex w-full items-center gap-2 rounded-xl border p-3 text-start ${role === r ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}>
            <span className="min-w-0 flex-1">
              <span className={`block text-sm font-bold ${role === r ? 'text-primary' : 'text-foreground'}`}>{ROLE_NAME[r]}</span>
              <span className="block text-[11px] text-muted-foreground">{ROLE_HINT[r]}</span>
            </span>
          </button>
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
      <button data-testid="role-confirm" disabled={!ok || busy} onClick={submit} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">
        {busy ? L("جارٍ الحفظ…") : person ? L("منح الدور") : L("التالي")}
      </button>
    </div>
  );
}

/** الخطوة ٣: الرسالة جاهزة برابطه الشخصي؛ تضغط الإرسال بيدك */
export function InviteShare({ name, phone, roleLabel, token, onDone }: { name: string; phone?: string; roleLabel: string; token: string; onDone: () => void }) {
  const text = inviteMessage(roleLabel, token);
  const wa = async () => {
    const n = waNumber(phone ?? '');
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast.success(L("نُسخت الرسالة"));
    } catch { /* ألغى المشاركة */ }
  };
  return (
    <div data-testid="invite-share" className="space-y-3">
      <div className="text-lg font-bold text-foreground">{L("أرسل لـ")}{' '}{name}</div>
      <div className="rounded-xl border border-border bg-card p-3 text-sm">{L("دور:")}{' '}<b>{roleLabel}</b><div className="text-[11px] text-muted-foreground">{L("الرابط له وحده، صالح ٣ أيام، ويُستعمل مرة واحدة.")}</div></div>
      <pre className="whitespace-pre-wrap rounded-xl border border-border bg-card p-3 text-xs leading-relaxed text-muted-foreground">{text}</pre>
      {!!phone && <button data-testid="send-wa" onClick={wa} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground"><Share2 className="h-4 w-4" />{L("أرسل بالواتساب")}</button>}
      <button onClick={share} className="w-full rounded-xl border border-border py-3 text-sm font-semibold">{L("مشاركة بتطبيق آخر")}</button>
      <button onClick={onDone} className="w-full py-2 text-xs text-muted-foreground">{L("تم")}</button>
    </div>
  );
}

export interface PendingLink { token: string; role: Role; invitee_name: string | null; field_name: string | null; shift_group: string | null; expires_at: string }
/** دعوات أنشأتها ولم تُقبل بعد: إعادة إرسال أو إلغاء */
export function PendingInvites({ reloadKey, onResend }: { reloadKey: number; onResend: (l: PendingLink) => void }) {
  const [rows, setRows] = useState<PendingLink[]>([]);
  const load = useCallback(async () => { const r = await db.rpc('list_role_invite_links'); setRows(r.error ? [] : ((r.data ?? []) as PendingLink[])); }, []);
  useEffect(() => { void load(); }, [load, reloadKey]);
  if (!rows.length) return null;
  const cancel = async (l: PendingLink) => {
    if (!window.confirm(L("إلغاء دعوة {0}؟", l.invitee_name || L("هذا الشخص")))) return;
    await db.rpc('revoke_role_invite_link', { _token: l.token }); void load();
  };
  return (
    <div data-testid="pending-invites" className="space-y-2">
      <div className="text-xs font-semibold text-muted-foreground">{L("دعوات بانتظار القبول (")}{rows.length})</div>
      {rows.map((l) => (
        <div key={l.token} className="flex items-center gap-2 rounded-xl border border-border bg-card p-3">
          <button onClick={() => onResend(l)} className="min-w-0 flex-1 text-start">
            <span className="block truncate text-sm font-semibold text-foreground">{l.invitee_name || L("بدون اسم")}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{chipText({ role: l.role, field_name: l.field_name, shift_group: l.shift_group })}{' '}{L("· اضغط لإعادة الإرسال")}</span>
          </button>
          <button aria-label={L("إلغاء الدعوة")} onClick={() => cancel(l)} className="rounded-lg border border-border p-2 text-destructive"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}
