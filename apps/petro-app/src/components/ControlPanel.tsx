import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { AdminGuide, GuideTarget, Task, loadAdminTasks } from '@/components/AdminGuide';
import { HolidaysSection, ShiftOffsetsSection, FieldsSection, RulesSection, RecurringSection, PlayersSection, ResultsSection } from '@/components/AdminHub';
import { TeamManager } from '@/components/TeamManager';
import { AdminPayrollPage } from '@/components/AdminPayrollPage';
import { PayRulesAdmin } from '@/components/PayRulesAdmin';
import type { PayrollEntry } from '@/utils/payrollCalendar';
import type { TabType } from '@/components/BottomNav';

type SectionId = 'counter' | 'payroll' | 'football' | 'people';

/** أي مهمة (من AdminGuide) تتبع أي قسم: لتظهر العلامة الحمراء على القسم الصحيح */
const SECTION_OF_TASK: Record<string, SectionId> = {
  payroll: 'counter', holidays: 'counter', nextyear: 'counter', school: 'counter', citizen: 'counter',
  rules: 'payroll',
  fields: 'football', gathering: 'football',
  captains: 'people', players: 'people',
};

function Block({ id, title, hint, todo, openId, openN, children }: { id: SectionId; title: string; hint: string; todo: number; openId: SectionId | null; openN: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (openId === id) { setOpen(true); setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
  }, [openId, openN, id]);
  return (
    <div ref={ref} data-testid={`panel-sec-${id}`} className="rounded-2xl border border-border bg-card">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-right">
        <span className="min-w-0">
          <span className="flex items-center gap-2 font-bold text-foreground">
            {title}
            {todo > 0 && <span data-testid={`panel-badge-${id}`} className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{todo}</span>}
          </span>
          <span className="block text-[11px] text-muted-foreground">{hint}</span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">{open ? 'إخفاء' : 'فتح'}</span>
      </button>
      {open && <div className="space-y-4 border-t border-border p-4">{children}</div>}
    </div>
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

/** لوحة التحكم الواحدة: تحلّ محل الإدارة والمواعيد والأعياد ومواعيد الرواتب. القاعدة تفرض الصلاحية (RLS)، والواجهة تُظهر لكل دور أقسامه فقط. */
export function ControlPanel({ onBack, onNavigate, payrollRaw, payrollError, savePayroll, removePayroll, payRules, savePayRules }: Props) {
  const { isAdmin, canEnterData, canEditCalendar, canEditPayroll, isLead, roles } = useAuth();
  const isCaptain = roles.some((r) => r.role === 'captain');
  const [signal, setSignal] = useState<{ id: SectionId | null; n: number }>({ id: null, n: 0 });
  const [tasks, setTasks] = useState<Task[]>([]);
  const refresh = useCallback(() => { if (isAdmin) loadAdminTasks().then(setTasks).catch(() => setTasks([])); }, [isAdmin]);
  useEffect(() => { refresh(); }, [refresh]);
  const todo = (s: SectionId) => tasks.filter((t) => !t.done && SECTION_OF_TASK[t.id] === s).length;

  const go = (t: GuideTarget) => {
    if ('tab' in t) { onNavigate(t.tab); return; }
    const map: Record<string, SectionId> = { holidays: 'counter', payroll: 'payroll', team: 'people', players: 'people', fields: 'football' };
    setSignal((x) => ({ id: map[t.section] ?? 'counter', n: x.n + 1 }));
  };

  const canCounter = canEditCalendar || canEnterData;
  const canFootball = isAdmin;
  const canPeople = isAdmin || isLead || isCaptain;

  return (
    <div data-testid="control-panel" dir="rtl" className="space-y-3 pb-24">
      <button onClick={onBack} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
        <ChevronRight className="h-4 w-4" /><span className="text-sm">رجوع</span>
      </button>
      <h1 className="text-xl font-bold text-foreground">لوحة التحكم</h1>
      {isAdmin && <AdminGuide onGo={go} />}

      {canCounter && (
        <Block id="counter" title="العدّاد والمواعيد" hint="الأعياد، الإجازات المدرسية، المناسبات، حساب المواطن، مواعيد الرواتب" todo={todo('counter')} openId={signal.id} openN={signal.n}>
          {canEditCalendar && (<>
            <div className="text-sm font-bold">الأعياد والمناسبات والإجازات المدرسية وحساب المواطن</div>
            <HolidaysSection />
            <div className="text-sm font-bold pt-2">إزاحة دورة الورديات</div>
            <ShiftOffsetsSection />
          </>)}
          {canEnterData && (<>
            <div className="text-sm font-bold pt-2">مواعيد الرواتب والكعب وقفل الراتب</div>
            <AdminPayrollPage entries={payrollRaw} error={payrollError} onSave={savePayroll} onRemove={removePayroll} />
          </>)}
        </Block>
      )}

      {(canEditPayroll) && (
        <Block id="payroll" title="الرواتب" hint="قواعد البدلات والخصومات التي يبني عليها كل موظف كعب راتبه" todo={todo('payroll')} openId={signal.id} openN={signal.n}>
          <PayRulesAdmin rules={payRules} onSave={savePayRules} />
        </Block>
      )}

      {canFootball && (
        <Block id="football" title="الكورة" hint="الملاعب، نوافذ الفراغ، التجمّع المتكرر، النتائج" todo={todo('football')} openId={signal.id} openN={signal.n}>
          <FieldsSection />
          <RulesSection />
          <RecurringSection />
          <ResultsSection />
          <button onClick={() => onNavigate('football')} className="w-full rounded-xl border border-border py-2 text-sm font-semibold">افتح تبويب الكورة (التجمّعات و«أفضل الأوقات»)</button>
        </Block>
      )}

      {canPeople && (
        <Block id="people" title="الأشخاص" hint="الأدوار والكباتن واللاعبون والحظر" todo={todo('people')} openId={signal.id} openN={signal.n}>
          <TeamManager />
          {isAdmin && <PlayersSection />}
        </Block>
      )}
    </div>
  );
}
