import { L, DIR } from '@/i18n/L';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Task, loadAdminTasks } from '@/components/AdminGuide';
import { HolidaysSection, ShiftOffsetsSection, FieldsSection, RulesSection, RecurringSection, PlayersSection, ResultsSection } from '@/components/AdminHub';
import { TeamManager } from '@/components/TeamManager';
import { AdminPayrollPage } from '@/components/AdminPayrollPage';
import { PayRulesAdmin } from '@/components/PayRulesAdmin';
import { PeopleList, PersonPage, RolePicker, InviteShare, ContactStep, chipText, type Person, type Invitee } from '@/components/PeoplePages';
import type { PayrollEntry } from '@/utils/payrollCalendar';
import type { TabType } from '@/components/BottomNav';

type View =
  | 'home' | 'tasks'
  | 'people' | 'person' | 'role' | 'invite' | 'invite-role' | 'invited' | 'players'
  | 'dates' | 'dates-hol' | 'dates-pay' | 'dates-shift'
  | 'pay'
  | 'ball' | 'ball-fields' | 'ball-rules' | 'ball-rec' | 'ball-res';
type Door = 'people' | 'dates' | 'pay' | 'ball';

const PARENT: Partial<Record<View, View>> = {
  tasks: 'home', people: 'home', person: 'people', role: 'person', invite: 'people', 'invite-role': 'invite', invited: 'people', players: 'people',
  dates: 'home', 'dates-hol': 'dates', 'dates-pay': 'dates', 'dates-shift': 'dates', pay: 'home',
  ball: 'home', 'ball-fields': 'ball', 'ball-rules': 'ball', 'ball-rec': 'ball', 'ball-res': 'ball',
};
const TITLE: Record<View, string> = {
  home: L("لوحة التحكم"), tasks: L("مهامي"), people: L("الأشخاص"), person: L("الشخص"), role: L("إضافة دور"), invite: L("إضافة مشرف · ١ من ٣"), 'invite-role': L("إضافة مشرف · ٢ من ٣"), invited: L("إضافة مشرف · ٣ من ٣"), players: L("اللاعبون"),
  dates: L("المواعيد"), 'dates-hol': L("الأعياد والإجازات وحساب المواطن"), 'dates-pay': L("مواعيد الرواتب والكعب"), 'dates-shift': L("إزاحة دورة الورديات"),
  pay: L("قواعد الرواتب"), ball: L("الكورة"), 'ball-fields': L("الملاعب"), 'ball-rules': L("نوافذ الفراغ"), 'ball-rec': L("التجمّع المتكرر"), 'ball-res': L("النتائج"),
};
/** أي باب تتبع كل مهمة: لتظهر العلامة الحمراء على الباب الصحيح */
const DOOR_OF_TASK: Record<string, Door> = {
  payroll: 'dates', holidays: 'dates', nextyear: 'dates', school: 'dates', citizen: 'dates',
  rules: 'pay', fields: 'ball', gathering: 'ball', captains: 'people', players: 'people',
};
const VIEW_OF_TASK: Record<string, View> = {
  payroll: 'dates-pay', holidays: 'dates-hol', nextyear: 'dates-hol', school: 'dates-hol', citizen: 'dates-hol',
  rules: 'pay', fields: 'ball-fields', captains: 'invite', players: 'players',
};

function Door({ title, hint, badge, onClick, testid }: { title: string; hint: string; badge?: number; onClick: () => void; testid?: string }) {
  return (
    <button data-testid={testid} onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-start active:scale-[0.99]">
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-base font-bold text-foreground">
          {title}
          {!!badge && badge > 0 && <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{badge}</span>}
        </span>
        <span className="block text-[11px] text-muted-foreground">{hint}</span>
      </span>
      <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

interface Props {
  onBack: () => void;
  onNavigate: (t: TabType) => void;
  payrollRaw: PayrollEntry[];
  payrollError: string | null;
  savePayroll: (e: PayrollEntry) => Promise<boolean>;
  removePayroll: (periodEnd: string) => Promise<boolean>;
  payRules: any;
  savePayRules: (r: any) => any;
}

/** لوحة التحكم: مهمة واحدة في كل شاشة بأسلوب «معلم»: بطاقة «مهمتك الآن» ثم أبواب؛ القاعدة تفرض الصلاحية (RLS) والواجهة تُظهر لكل دور بابه فقط. */
export function ControlPanel({ onBack, onNavigate, payrollRaw, payrollError, savePayroll, removePayroll, payRules, savePayRules }: Props) {
  const { isAdmin, canEnterData, canEditCalendar, canEditPayroll, isLead, roles } = useAuth();
  const isCaptain = roles.some((r) => r.role === 'captain');
  const [view, setView] = useState<View>(() => { try { if (sessionStorage.getItem('petro_panel_start') === 'invite') { sessionStorage.removeItem('petro_panel_start'); return 'invite'; } } catch { /* */ } return 'home'; });
  const [person, setPerson] = useState<Person | null>(null);
  const [invitee, setInvitee] = useState<Invitee | null>(null);
  const [invited, setInvited] = useState<{ name: string; phone?: string; role: string; token: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(() => {
    if (!isAdmin) return;
    loadAdminTasks().then((t) => { setTasks(t); setFailed(false); }).catch(() => setFailed(true));
  }, [isAdmin]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (view === 'home') refresh(); }, [view, refresh]);

  const open = (tasks ?? []).filter((t) => !t.done);
  const badge = (d: Door) => open.filter((t) => DOOR_OF_TASK[t.id] === d).length;

  const canDates = canEditCalendar || canEnterData;
  const canPay = canEditPayroll;
  const canBall = isAdmin;
  const canPeople = isAdmin || isLead || isCaptain;

  const go = (v: View) => { window.scrollTo?.({ top: 0 }); setView(v); };
  const back = () => { const p = PARENT[view]; if (p) go(p); else onBack(); };
  const runTask = (t: Task) => {
    if ('tab' in t.target) { onNavigate(t.target.tab); return; }
    go(VIEW_OF_TASK[t.id] ?? 'home');
  };

  const first = open[0];

  return (
    <div data-testid="control-panel" dir={DIR} className="space-y-3 pb-24">
      <button onClick={back} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
        <ChevronRight className="h-4 w-4" /><span className="text-sm">{L("رجوع")}</span>
      </button>
      <h1 className="text-xl font-bold text-foreground">{view === 'person' && person ? (person.display_name || person.email) : TITLE[view]}</h1>

      {view === 'home' && (
        <div className="space-y-3">
          {isAdmin && (
            failed ? (
              <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">{L("تعذّر تحميل المهام.")}{' '}<button className="font-semibold text-primary" onClick={refresh}>{L("أعد المحاولة")}</button></div>
            ) : !tasks ? (
              <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{L("أجهّز مهمتك…")}</div>
            ) : first ? (
              <div data-testid="guide-next" className="space-y-1 rounded-2xl border border-primary/30 bg-primary/5 p-4">
                <div className="text-xs font-semibold text-primary">{L("مهمتك الآن · 1 من")}{' '}{open.length}</div>
                <div className="text-base font-bold text-foreground">{first.title}</div>
                <div className="text-sm leading-relaxed text-muted-foreground">{first.detail}</div>
                <button onClick={() => runTask(first)} className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground active:scale-[0.99]">
                  {first.cta}<ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div data-testid="guide-alldone" className="flex items-center gap-2 rounded-2xl border border-border bg-card p-4 text-sm font-semibold text-emerald-600"><CheckCircle2 className="h-5 w-5" />{L("كل شيء جاهز، لا شيء ينتظرك اليوم.")}</div>
            )
          )}
          {isAdmin && <button data-testid="home-add-supervisor" onClick={() => go('invite')} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground">{L("إضافة مشرف")}</button>}
          {canPeople && <Door testid="door-people" title={L("الأشخاص")} hint={L("الأدوار والدعوات")} badge={badge('people')} onClick={() => go('people')} />}
          {canDates && <Door testid="door-dates" title={L("المواعيد")} hint={L("الأعياد، الإجازات، الرواتب")} badge={badge('dates')} onClick={() => go('dates')} />}
          {canPay && <Door testid="door-pay" title={L("الرواتب")} hint={L("قواعد البدلات والخصومات")} badge={badge('pay')} onClick={() => go('pay')} />}
          {canBall && <Door testid="door-ball" title={L("الكورة")} hint={L("الملاعب والتجمّعات والنتائج")} badge={badge('ball')} onClick={() => go('ball')} />}
          {isAdmin && tasks && tasks.length > 0 && (
            <button onClick={() => go('tasks')} className="w-full rounded-xl border border-border py-3 text-sm font-semibold">{L("كل مهامي (")}{open.length})</button>
          )}
        </div>
      )}

      {view === 'tasks' && tasks && (
        <div className="space-y-2">
          {tasks.map((t) => (
            <button key={t.id} onClick={() => runTask(t)} className="flex w-full items-center gap-2 rounded-xl border border-border bg-card p-3 text-start">
              {t.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <CircleAlert className="h-4 w-4 shrink-0 text-red-500" />}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">{t.title}</span>
                <span className="block text-[11px] text-muted-foreground">{t.detail}</span>
              </span>
              <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}

      {view === 'people' && (isAdmin ? (
        <PeopleList reloadKey={reload} onInvite={() => go('invite')} onOpen={(p) => { setPerson(p); go('person'); }}
          onResend={(l) => { setInvited({ name: l.invitee_name || L("المشرف"), role: chipText({ role: l.role, field_name: l.field_name, shift_group: l.shift_group }), token: l.token }); go('invited'); }} />
      ) : <TeamManager leadMode />)}
      {view === 'person' && person && isAdmin && (
        <PersonPage person={person} onAddRole={() => go('role')}
          onChanged={() => { setReload((n) => n + 1); go('people'); }} />
      )}
      {view === 'role' && person && isAdmin && (
        <RolePicker person={person} onDone={() => { setReload((n) => n + 1); go('people'); }} />
      )}
      {view === 'invite' && isAdmin && <ContactStep onNext={(i) => { setInvitee(i); go('invite-role'); }} />}
      {view === 'invite-role' && isAdmin && invitee && (
        <RolePicker invitee={invitee} onDone={(token, role) => { if (!token) return; setInvited({ name: invitee.name, phone: invitee.phone, role: role ?? '', token }); setReload((n) => n + 1); go('invited'); }} />
      )}
      {view === 'invited' && invited && <InviteShare name={invited.name} phone={invited.phone} roleLabel={invited.role} token={invited.token} onDone={() => go('people')} />}
      {view === 'players' && isAdmin && <PlayersSection />}

      {view === 'dates' && (
        <div className="space-y-3">
          {canEditCalendar && <Door title={L("الأعياد والإجازات وحساب المواطن")} hint={L("تظهر في تقويم الجميع")} badge={open.filter((t) => VIEW_OF_TASK[t.id] === 'dates-hol').length} onClick={() => go('dates-hol')} />}
          {canEnterData && <Door title={L("مواعيد الرواتب والكعب")} hint={L("قفل الراتب وموعد الصرف")} badge={open.filter((t) => VIEW_OF_TASK[t.id] === 'dates-pay').length} onClick={() => go('dates-pay')} />}
          {canEditCalendar && <Door title={L("إزاحة دورة الورديات")} hint={L("عند تغيّر الجدول")} onClick={() => go('dates-shift')} />}
        </div>
      )}
      {view === 'dates-hol' && canEditCalendar && <HolidaysSection />}
      {view === 'dates-pay' && canEnterData && <AdminPayrollPage entries={payrollRaw} error={payrollError} onSave={savePayroll} onRemove={removePayroll} />}
      {view === 'dates-shift' && canEditCalendar && <ShiftOffsetsSection />}

      {view === 'pay' && canPay && <PayRulesAdmin rules={payRules} onSave={savePayRules} />}

      {view === 'ball' && canBall && (
        <div className="space-y-3">
          <Door title={L("الملاعب")} hint={L("إضافة ملعب وتعديله")} onClick={() => go('ball-fields')} />
          <Door title={L("نوافذ الفراغ")} hint={L("أوقات الفراغ لكل وردية")} onClick={() => go('ball-rules')} />
          <Door title={L("التجمّع المتكرر")} hint={L("تجمّع ينشأ كل أسبوع")} onClick={() => go('ball-rec')} />
          <Door title={L("النتائج")} hint={L("نتائج المباريات")} onClick={() => go('ball-res')} />
          <Door title={L("تبويب الكورة")} hint={L("التجمّعات و«أفضل الأوقات»")} onClick={() => onNavigate('football')} />
        </div>
      )}
      {view === 'ball-fields' && canBall && <FieldsSection />}
      {view === 'ball-rules' && canBall && <RulesSection />}
      {view === 'ball-rec' && canBall && <RecurringSection />}
      {view === 'ball-res' && canBall && <ResultsSection />}
    </div>
  );
}
