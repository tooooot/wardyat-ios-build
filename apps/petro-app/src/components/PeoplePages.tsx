import { L, isEN } from '@/i18n/L';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Contact, MessageCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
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
// «مُدخِل بيانات» دور قديم: يظهر لأصحابه ولا يُمنح من جديد
const ROLE_ORDER: Role[] = ['captain', 'lead_captain', 'calendar_editor', 'payroll_editor', 'admin'];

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
      {[[L("المشرفون"), shown.filter((p) => p.roles.length)], [L("اللاعبون"), shown.filter((p) => !p.roles.length)]].map(([title, list]) => (list as Person[]).length > 0 && (
      <div key={title as string} className="space-y-2">
        <div className="text-xs font-semibold text-muted-foreground">{title as string} ({(list as Person[]).length})</div>
        {(list as Person[]).map((p) => (
          <button key={p.user_id} data-testid="person-card" onClick={() => onOpen(p)} className="flex w-full items-center gap-2 rounded-xl border border-border bg-card p-3 text-start">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-foreground">{p.display_name || L("بدون اسم")}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{p.roles.length ? p.roles.map(chipText).join(isEN ? ', ' : ' ، ') : L("لاعب عادي")}</span>
            </span>
            <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
      ))}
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
            <button aria-label={L("سحب الدور")} onClick={() => revoke(r)} className="rounded-lg border border-border px-3 py-2 text-xs font-bold text-destructive">{L("سحب")}</button>
          </div>
        ))}
      </div>
      <button data-testid="add-role" onClick={onAddRole} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground">{L("إضافة دور")}</button>
    </div>
  );
}

export interface Invitee { name: string; phone: string }

/** شاشة واحدة: (من هو؟ ثم) دوره ثم زر واحد. person = منح لمسجّل، وإلا دعوة برابط شخصي تُرسل بالواتساب */
export function RolePicker({ person, leadMode, onDone }: { person?: Person; leadMode?: boolean; onDone: (invite?: Invite) => void }) {
  const allFields = useFields();
  const { roles: myRoles } = useAuth();
  // الكابتن الرئيسي يرى ملاعبه فقط
  const mine = leadMode ? (myRoles ?? []).filter((r: any) => r.role === 'lead_captain') : [];
  const fields = !leadMode || mine.some((r: any) => !r.field_id) ? allFields : allFields.filter((x) => mine.some((r: any) => r.field_id === x.id));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('captain');
  const [fieldId, setFieldId] = useState('');
  const [group, setGroup] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!fieldId && fields[0]) setFieldId(fields[0].id); }, [fields, fieldId]);
  const roles = ROLE_ORDER.filter((r) => !leadMode || r === 'captain');
  const needsField = role === 'captain' || role === 'lead_captain';
  const who = !!person || (name.trim().length > 0 && waNumber(phone).length >= 9);
  const ok = who && (!needsField || !!fieldId);

  const fromContacts = async () => {
    const c = await pickContact();
    if (!c) { toast(L("لم تُختر جهة اتصال. اكتب الاسم والرقم")); return; }
    setName(c.name); setPhone(c.phone);
  };

  const submit = async () => {
    if (role === 'admin' && !window.confirm(L("دور «مدير» يعطي كل الصلاحيات ويستطيع تعيين غيره. متأكد؟"))) return;
    setBusy(true);
    const args = { _role: role, _field_id: needsField ? fieldId : null, _group: role === 'captain' && group ? group : null };
    if (person) {
      const { error } = await db.rpc('grant_role_to_user', { _uid: person.user_id, ...args });
      setBusy(false);
      if (error) { toast.error(L("تعذّر المنح")); return; }
      toast.success(L("أُضيف الدور"));
      onDone();
      return;
    }
    const { data, error } = await db.rpc('create_role_invite_link', { ...args, _name: name.trim(), _phone: phone.trim() });
    setBusy(false);
    if (error || typeof data !== 'string') { toast.error(L("تعذّر إنشاء الرابط")); return; }
    onDone({ name: name.trim(), phone: phone.trim(), role, token: data, fresh: true });
  };

  return (
    <div data-testid="role-picker" className="space-y-3">
      {!person && (
        <div data-testid="contact-step" className="space-y-2">
          {nativeContacts() && (
            <button data-testid="pick-contact" onClick={fromContacts} className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary py-3 text-sm font-bold text-primary"><Contact className="h-4 w-4" />{L("من جهات الاتصال")}</button>
          )}
          <Input placeholder={L("اسمه")} value={name} onChange={(e) => setName(e.target.value)} />
          <Input dir="ltr" inputMode="tel" placeholder="05xxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      )}
      <div className="space-y-2">
        {roles.map((r) => (
          <div key={r} className={`rounded-xl border ${role === r ? 'border-primary bg-primary/10' : r === 'admin' ? 'mt-4 border-destructive/40 bg-card' : 'border-border bg-card'}`}>
            <button onClick={() => setRole(r)} className="w-full p-3 text-start">
              <span className={`block text-sm font-bold ${role === r ? 'text-primary' : 'text-foreground'}`}>{ROLE_NAME[r]}</span>
              <span className="block text-[11px] text-muted-foreground">{ROLE_HINT[r]}</span>
            </button>
            {role === r && needsField && (
              <div className="flex gap-2 px-3 pb-3">
                <select aria-label={L("الملعب")} value={fieldId} onChange={(e) => setFieldId(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-border bg-background p-2 text-sm">
                  {fields.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                {r === 'captain' && (
                  <select aria-label={L("المجموعة")} value={group} onChange={(e) => setGroup(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-border bg-background p-2 text-sm">
                    <option value="">{L("كل المجموعات")}</option>
                    {GROUPS.map((g) => <option key={g} value={g}>{L("مجموعة {0}", g)}</option>)}
                  </select>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <button data-testid="role-confirm" disabled={!ok || busy} onClick={submit} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">
        {busy ? L("جارٍ الحفظ…") : person ? L("منح الدور") : L("أرسل الدعوة بالواتساب")}
      </button>
    </div>
  );
}

export interface Invite { name: string; phone?: string; role: Role; token: string; fresh?: boolean }

/** بعد الإنشاء: يفتح واتساب برسالة جاهزة (ترسلها بيدك)، ثم يسأل هل أرسلتها */
export function InviteShare({ name, phone, role, token, fresh, onDone }: Invite & { onDone: () => void }) {
  const text = inviteMessage(role, token);
  const [sent, setSent] = useState(false);
  const opened = useRef(false);
  const wa = () => { window.open(`https://wa.me/${waNumber(phone ?? '')}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); };
  useEffect(() => { if (fresh && phone && !opened.current) { opened.current = true; wa(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast.success(L("نُسخت الرسالة"));
    } catch { /* ألغى المشاركة */ }
  };
  const confirmSent = async () => { setSent(true); await db.rpc('mark_role_invite_sent', { _token: token }); onDone(); };
  return (
    <div data-testid="invite-share" className="space-y-3">
      <div className="text-lg font-bold text-foreground">{L("أرسل لـ {0}", name)}</div>
      <div className="rounded-xl border border-border bg-card p-3 text-sm">{L("دور:")}{' '}<b>{ROLE_NAME[role]}</b><div className="text-[11px] text-muted-foreground">{L("الرابط له وحده، صالح ٣ أيام، ويُستعمل مرة واحدة.")}</div></div>
      <div dir="rtl" className="whitespace-pre-wrap break-all rounded-xl border border-border bg-card p-3 text-xs leading-relaxed text-muted-foreground">{text}</div>
      {!!phone && <button data-testid="send-wa" onClick={wa} className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary py-3 text-sm font-bold text-primary"><MessageCircle className="h-4 w-4" />{L("أرسل بالواتساب")}</button>}
      <button onClick={share} className="w-full rounded-xl border border-border py-3 text-sm font-semibold">{L("مشاركة بتطبيق آخر")}</button>
      <button data-testid="invite-sent" disabled={sent} onClick={confirmSent} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">{L("نعم، أرسلتها")}</button>
      <button onClick={onDone} className="w-full rounded-xl border border-border py-3 text-sm font-semibold">{L("لم أرسلها بعد")}</button>
    </div>
  );
}

export interface PendingLink { token: string; role: Role; invitee_name: string | null; field_name: string | null; shift_group: string | null; expires_at: string; invitee_phone: string | null; sent_at: string | null; opened_at: string | null }
const linkState = (l: PendingLink) => (l.opened_at ? L("فتح الرابط") : l.sent_at ? L("أُرسلت") : L("لم تُرسل"));
const daysLeft = (iso: string) => Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 86400000));
/** دعوات لم تُقبل بعد: حالتها، إعادة إرسال أو إلغاء */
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
            <span className="block truncate text-[11px] text-muted-foreground">{chipText({ role: l.role, field_name: l.field_name, shift_group: l.shift_group })}</span>
            <span className="block text-[11px] font-semibold text-primary">{linkState(l)} · {L("تنتهي خلال {0} يوم", daysLeft(l.expires_at))} · {L("أعد الإرسال")}</span>
          </button>
          <button aria-label={L("إلغاء الدعوة")} onClick={() => cancel(l)} className="rounded-lg border border-border p-2 text-destructive"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}
