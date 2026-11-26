import { useEffect, useMemo, useState } from 'react';
import { loanPayoff } from '@/utils/homeLoan';
import { buildCompanyStub } from '@/utils/companyStub';
import { format, parseISO, differenceInCalendarDays } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Plus, Trash2, Wallet, Clock, Sparkles, Car, Home, ShieldAlert, Briefcase, Landmark, PiggyBank, UserX, MinusCircle, CalendarCheck, ShieldCheck, ReceiptText, LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { StubDocument } from '@/components/pay/StubDocument';
import { HeroCard, QuickStat, Section, ExplainRow, InfoCard, Collapsible } from '@/components/pay/PayParts';
import { Input } from '@/components/ui/input';
import { ShiftConfig, ShiftGroup } from '@/types/shift';
import { getShiftForDate, getShiftRun, toArabicNumerals } from '@/utils/shiftCalculator';
import { AnnualPaymentsEditor } from '@/components/pay/AnnualPaymentsEditor';
import { HOURS_12_AVAILABLE, PaySettings, PayRules, DEFAULT_PAY_RULES, effectiveRate, monthlyAllowances, AllowanceMethod, DeductionBase, LeaveCode, summarize, HoursSystem, DayType, estimatePay, buildStubLines, DayHours, applyOverrides, OverridableRate, dailyBreakdown, LeaveMap, LEAVE_TYPES, earnsSeventhDay, nextOccurrence, baseMultiplier, OFF_DAY_MULTIPLIER, RAMADAN_MULTIPLIER } from '@/utils/payPeriod';
import { WorkLogMap } from '@/utils/workLogs';
import { useStubArchive, StubSnapshot } from '@/hooks/useStubArchive';
import { addDays } from 'date-fns';
import { PayWizard } from '@/components/PayWizard';
import { PayrollEntry, getPeriodFromCalendar, getPendingPeriod, nextDates, isStubDay } from '@/utils/payrollCalendar';

interface Props {
  logs: WorkLogMap;
  config: ShiftConfig;
  group: ShiftGroup;
  settings: PaySettings;
  onUpdateSettings: (patch: Partial<PaySettings>) => void;
  /** مواعيد الشركة المعلنة (قد تكون فارغة) */
  payroll?: PayrollEntry[];
  /** الإجازات/الغيابات المسجّلة في التقويم برموزها */
  leaves?: LeaveMap;
  /** قواعد الإدارة (بدلات/خصومات) */
  rules?: PayRules;
  /** إضافة/مسح إجازة لعدة أيام دفعة واحدة */
  onSetLeaveRange?: (from: string, to: string, code: LeaveCode | null) => void;
}

const fmtDate = (k: string) => format(parseISO(k), 'd MMMM', { locale: ar });
const n = (x: number) => toArabicNumerals(Math.round(x * 10) / 10).replace('.', '٫');

export function PayPeriodPage({ logs, config, group, settings: rawSettings, onUpdateSettings, payroll = [], leaves, rules: rulesProp = DEFAULT_PAY_RULES, onSetLeaveRange }: Props) {
  const [tab, setTab] = useState<'stub' | 'rules' | 'leaves' | 'archive' | 'help'>('stub');
  const archive = useStubArchive();
  const [docOf, setDocOf] = useState<StubSnapshot | null>(null);
  useEffect(() => { archive.prune(rawSettings.archiveMonths ?? 12); }, [rawSettings.archiveMonths]);
  const rules = useMemo(() => applyOverrides(rulesProp, rawSettings.rateOverrides), [rulesProp, rawSettings.rateOverrides]);
  const eff = useMemo(() => {
    const hourlyRate = effectiveRate(rawSettings, rules);
    // الأوفرتايم «مع البدلات»: (البيسك + البدلات الشهرية) ÷ القاسم؛ أعلى من البيسك فقط. السعر المدخل يدوياً يبقى كما هو.
    let overtimeRate: number | null = null;
    if (rawSettings.overtimeBase === 'basic_allow' && !(rawSettings.hourlyRate && rawSettings.hourlyRate > 0) && rawSettings.basicSalary && rules.hourDivisor > 0) {
      overtimeRate = Math.round(((rawSettings.basicSalary + monthlyAllowances({ ...rawSettings, hourlyRate }, rules).total) / rules.hourDivisor) * 10000) / 10000;
    }
    return { ...rawSettings, hourlyRate, overtimeRate };
  }, [rawSettings, rules]);
  const otRates = useMemo(() => {
    const manual = !!(rawSettings.hourlyRate && rawSettings.hourlyRate > 0);
    const base = eff.hourlyRate;
    const withAllow = !manual && rawSettings.basicSalary && rules.hourDivisor > 0
      ? Math.round(((rawSettings.basicSalary + monthlyAllowances(eff, rules).total) / rules.hourDivisor) * 10000) / 10000
      : base;
    return { basic: base, basic_allow: withAllow };
  }, [eff, rawSettings, rules]);
  const settings = eff;
  const dayHours = useMemo<DayHours>(() => {
    const m: DayHours = {};
    for (const [k, o] of Object.entries(config.overrides ?? {})) if (o.type !== 'off') m[k] = HOURS_12_AVAILABLE ? o.hours : 8;
    return m;
  }, [config.overrides]);
  const isWork = (d: Date) => getShiftForDate(d, group, config) !== 'off';
  const today = new Date();
  const earns = (d: Date) => earnsSeventhDay(d, (x) => getShiftRun(x, group, config), (k) => !!leaves?.[k]);
  const cur = useMemo(
    () => getPeriodFromCalendar(new Date(), payroll, settings.cutoffDay),
    [payroll, settings.cutoffDay],
  );
  const s = useMemo(
    () => summarize(new Date(), logs, settings, isWork, { from: cur.from, to: cur.to }, earns, leaves, dayHours),
    [logs, settings, group, config, cur.from, cur.to, leaves],
  );
  // الفترة المنتهية التي لم يُصرف راتبها: هي المهمة يوم كعب الشيك
  const pending = useMemo(() => getPendingPeriod(new Date(), payroll, settings.cutoffDay), [payroll, settings.cutoffDay]);
  const p = useMemo(
    () => (pending ? summarize(new Date(pending.to + 'T12:00:00'), logs, settings, isWork, { from: pending.from, to: pending.to }, earns, leaves, dayHours) : null),
    [pending, logs, settings, group, config, leaves],
  );
  const next = nextDates(today, payroll);
  /** وضع الشهر الكامل: نهاية الفترة آخر الشهر (كعوب الشركة)، والمواعيد المعلنة للإيداع والكعب فقط */
  const monthMode = settings.cutoffDay === 0;
  const cutoffUp = monthMode || payroll.length === 0 ? nextOccurrence(today, settings.cutoffDay) : next.cutoff;
  const stubToday = isStubDay(today, payroll) || (payroll.length === 0 && settings.stubDay != null && today.getDate() === settings.stubDay);
  const est = useMemo(() => estimatePay(s, settings, rules), [s, settings]);
  const rows = useMemo(() => dailyBreakdown(cur, today, logs, settings, isWork, earns, leaves, dayHours), [cur, logs, settings, group, config, leaves]);
  const todayRow = rows.find((r) => r.date === format(today, 'yyyy-MM-dd'));
  const personal = {
    stub: settings.stubDay != null ? nextOccurrence(today, settings.stubDay) : null,
    salary: settings.salaryDay != null ? nextOccurrence(today, settings.salaryDay) : null,
  };
  const todayStr = format(today, 'yyyy-MM-dd');
  const countSeventh = (from: string, to: string, afterKey?: string) => {
    let c = 0;
    for (let d = parseISO(from); format(d, 'yyyy-MM-dd') <= to; d = addDays(d, 1)) {
      const k = format(d, 'yyyy-MM-dd');
      if ((!afterKey || k > afterKey) && settings.seventhDayBonus && earns(d)) c += 1;
    }
    return c;
  };
  const upcomingSeventh = useMemo(() => countSeventh(cur.from, cur.to, todayStr), [cur, group, config, leaves, settings.seventhDayBonus]);
  const basicMissing = !(rawSettings.basicSalary && rawSettings.basicSalary > 0);
  const soFarFrac = s.periodDays ? s.periodDaysSoFar / s.periodDays : 0;
  const nextPeriod = useMemo(() => getPeriodFromCalendar(addDays(parseISO(cur.to), 1), payroll, settings.cutoffDay), [cur.to, payroll, settings.cutoffDay]);
  const nextSum = useMemo(
    () => summarize(addDays(parseISO(nextPeriod.from), -1), {}, settings, isWork, { from: nextPeriod.from, to: nextPeriod.to }, earns, leaves, dayHours),
    [nextPeriod, settings, group, config, leaves],
  );
  const nextEst = useMemo(() => (settings.hourlyRate ? estimatePay(nextSum, settings, rules) : null), [nextSum, settings, rules]);
  const nextSeventh = useMemo(() => countSeventh(nextPeriod.from, nextPeriod.to), [nextPeriod, group, config, leaves, settings.seventhDayBonus]);
  const latestDoc = useMemo(() => {
    const list = Object.values(archive.items).sort((a, b) => b.to.localeCompare(a.to));
    const top = list[0];
    return top && differenceInCalendarDays(today, parseISO(top.to)) <= 7 ? top : null;
  }, [archive.items]);
  const money = (x: number | null) => (x == null ? '—' : `${n(x)} ريال`);
  const dueLabel = (u: { daysLeft: number } | null) => (u ? (u.daysLeft === 0 ? 'اليوم' : `بعد ${n(u.daysLeft)} يوم`) : '—');
  const baseText = settings.deductionBase === 'basic' ? 'الأجر الخاضع للاشتراك' : settings.deductionBase === 'basic_allow' ? 'البيسك مع البدلات' : 'البيسك والبدلات والأوفرتايم';
  const r2n = (x: number) => Math.round(x * 100) / 100;
  const hcSo = r2n(est.allowanceFull.housingCompany * est.allowFracSo);
  const hcTot = r2n(est.allowanceFull.housingCompany * est.allowFracTot);
  const baseSo = r2n((est.straightPaySoFar ?? 0) + est.absenceDeductionSoFar);
  const baseTot = r2n((est.straightPayTotal ?? 0) + est.absenceDeductionTotal);
  const loanSo = r2n(est.homeLoan * soFarFrac);
  const savSo = r2n(est.savings * soFarFrac);
  const incSo = r2n(baseSo + (est.overtimePay ?? 0) + (est.seventhPaySoFar ?? 0) + est.allowancesCalcSoFar + hcSo + est.allowances);
  const incTot = r2n(baseTot + (est.overtimePay ?? 0) + (est.seventhPayTotal ?? 0) + est.allowancesCalcTotal + hcTot + est.allowances);
  const dedSo = r2n(hcSo + est.absenceDeductionSoFar + est.shortDeduction + est.sanedSoFar + est.gosiSoFar + loanSo + savSo + est.deductions);

  const updateType = (id: string, patch: Partial<DayType>) =>
    onUpdateSettings({ dayTypes: settings.dayTypes.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

  const numField = (v: number | null, set: (x: number | null) => void, props: { min?: string; max?: string; step?: string; disabled?: boolean } = {}) => (
    <Input type="number" inputMode="decimal" {...props} value={v ?? ''}
      onChange={(e) => set(e.target.value === '' ? null : parseFloat(e.target.value))} />
  );
  const announced = payroll.length > 0;
  const estP = p ? estimatePay(p, settings, rules) : null;
  const checkKey = pending && p ? pending.to : cur.to;
  const checkEst = pending && p ? estP : est;
  const actual = settings.stubChecks[checkKey];
  const [newHol, setNewHol] = useState({ date: '', name: '' });

  const [firstUse] = useState(() => {
    const k = 'stub-first-use';
    let v = localStorage.getItem(k);
    if (!v) { v = format(new Date(), 'yyyy-MM-dd'); localStorage.setItem(k, v); }
    return v;
  });
  // أرشفة كعب كل فترة منتهية (لقطة تبقى على الجهاز) من أول استعمال
  useEffect(() => {
    if (!settings.hourlyRate) return;
    const snaps: StubSnapshot[] = [];
    let anchor = parseISO(cur.from);
    for (let i = 0; i < 24; i++) {
      const per = getPeriodFromCalendar(addDays(anchor, -1), payroll, settings.cutoffDay);
      if (per.to < firstUse || per.to >= todayStr) break;
      const sum = summarize(parseISO(per.to + 'T12:00:00'), logs, settings, isWork, { from: per.from, to: per.to }, earns, leaves, dayHours);
      const e = estimatePay(sum, settings, rules);
      snaps.push({
        from: per.from, to: per.to, days: sum.workDaysTotal, regularHours: sum.regularHoursTotal,
        overtimeHours: sum.overtimeHours, seventhHours: sum.seventhHours,
        straight: e.straightPayTotal, overtime: e.overtimePay, seventh: e.seventhPaySoFar,
        allowances: e.allowancesCalcTotal + e.allowances, deductions: e.sanedTotal + e.gosiTotal + e.homeLoan + e.savings + e.deductions,
        gross: e.grossProjected, net: e.netProjected, savedAt: new Date().toISOString(),
        lines: buildStubLines(sum, e, settings), rate: e.rate, hoursSystem: settings.hoursSystem,
      });
      anchor = parseISO(per.from);
    }
    if (snaps.length) archive.save(snaps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.from, settings.hourlyRate, firstUse]);
  const [leaveForm, setLeaveForm] = useState<{ code: LeaveCode; from: string; to: string }>({ code: 'L', from: '', to: '' });
  const leaveRanges = useMemo(() => {
    const keys = Object.keys(leaves ?? {}).sort();
    const out: { code: LeaveCode; from: string; to: string; days: number }[] = [];
    for (const k of keys) {
      const c = leaves![k];
      const last = out[out.length - 1];
      if (last && last.code === c && format(addDays(parseISO(last.to), 1), 'yyyy-MM-dd') === k) { last.to = k; last.days += 1; }
      else out.push({ code: c, from: k, to: k, days: 1 });
    }
    return out.reverse();
  }, [leaves]);
  const leaveDaysTotalYear = leaveRanges.reduce((a, r) => a + r.days, 0);

  return (
    <div className="space-y-4 pb-24">
      <h2 className="text-xl font-bold text-foreground">كعب الشيك</h2>
      {!rawSettings.setupDone ? (
        <PayWizard settings={rawSettings} onUpdate={onUpdateSettings} onDone={() => { onUpdateSettings({ setupDone: true }); setTab('stub'); }} />
      ) : (<>
      <div className="grid grid-cols-5 gap-1 rounded-2xl bg-secondary/70 p-1" role="tablist">
        {([['stub', 'كعب الشيك'], ['rules', 'المدخلات'], ['leaves', 'الإجازات'], ['archive', 'الأرشيف'], ['help', 'التعليمات']] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-xl px-1 py-2 text-[11px] font-bold transition-all ${tab === id ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'stub' && (<>
        {stubToday && p && (
          <div role="status" className="rounded-2xl border-2 border-primary bg-primary/10 p-4">
            <div className="font-bold text-primary">نزل كعب الشيك اليوم</div>
            <div className="mt-1 text-sm">
              ما سجّلته للفترة المنتهية: {n(p.workDaysTotal)} يوم دوام + {n(p.overtimeHours)} ساعة أوفرتايم{p.overtimePay != null ? ` (≈ ${n(p.overtimePay)} ريال)` : ''}. قارنها بكعب الشيك.
            </div>
          </div>
        )}

        {latestDoc && (
          <button type="button" data-testid="new-doc" onClick={() => setDocOf(latestDoc)}
            className="flex w-full items-center justify-between rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-right active:scale-[0.99]">
            <span>
              <span className="block text-sm font-bold text-primary">صدر كشف فترتك المنتهية</span>
              <span className="block text-[11px] text-muted-foreground">{fmtDate(latestDoc.from)} – {fmtDate(latestDoc.to)} · الصافي {money(latestDoc.net)}</span>
            </span>
            <span className="text-xs font-bold text-primary">افتح</span>
          </button>
        )}

        {est.rate == null ? (
          <div className="rounded-2xl border border-dashed border-border p-5 text-sm" data-testid="need-basic">
            <div className="mb-1 font-bold">لنبدأ بالمدخلات</div>
            أدخل البيسك والدرجة في «المدخلات» (أو أعد الأسئلة منها) لتظهر لك بطاقة الراتب والبنود.
          </div>
        ) : (<>
          <HeroCard
            label="ما سينزل في حسابك حتى اليوم"
            value={money(est.netSoFar)}
            projected={money(est.netProjected)}
            period={`${fmtDate(s.period.from)} – ${fmtDate(s.period.to)}`}
            progress={soFarFrac}
            progressLabel={`اليوم ${n(s.periodDaysSoFar)} من ${n(s.periodDays)} يوماً في الفترة · ${cur.announced ? 'فترة الشركة' : 'فترة تقديرية'}`}
            chips={[
              { label: monthMode ? 'نهاية الفترة' : 'الكت أوف', value: dueLabel(cutoffUp) },
              { label: 'كعب الشيك', value: dueLabel(next.stub ?? personal.stub) },
              { label: 'الراتب', value: dueLabel(next.salary ?? personal.salary) },
            ]}
          />

          <div className="grid grid-cols-3 gap-2.5">
            <QuickStat icon={CalendarCheck} label="أيام الدوام" value={n(s.workDaysSoFar)} sub={`من ${n(s.workDaysTotal)}`} />
            <QuickStat icon={Clock} label="أوفرتايم" value={n(s.overtimeHours)} sub={`ساعة · ${n(s.overtimeDays)} يوم`} tone="accent" />
            <QuickStat icon={Sparkles} label="اليوم السابع" value={n(s.seventhDays)} sub={s.futureBonusWeighted > 0 ? `متوقع بعدها ${n(upcomingSeventh)}` : 'يوم'} tone="accent" />
          </div>

          <div data-testid="stub-style-toggle" className="flex gap-1 rounded-xl border border-border bg-card p-1 text-xs font-bold">
            {([['app', 'عرض التطبيق'], ['company', 'مطابق لكعب الشركة']] as const).map(([id, label]) => (
              <button key={id} type="button" data-testid={`stub-style-${id}`} onClick={() => onUpdateSettings({ stubStyle: id })}
                className={`flex-1 rounded-lg px-3 py-2 ${(settings.stubStyle ?? 'app') === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{label}</button>
            ))}
          </div>

          {settings.stubStyle === 'company' && (() => {
            const cs = buildCompanyStub(s, est, settings);
            const f = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const rows = Math.max(cs.comp.length, cs.ded.length);
            return (
              <div data-testid="company-stub" dir="ltr" className="rounded-2xl border border-border bg-card p-4 text-[12px] leading-6">
                <div className="text-center font-bold">Earnings and Deductions Statement</div>
                <div className="mb-2 text-center text-muted-foreground">Period Ending : {cs.periodEnding} (estimate)</div>
                <div className="mb-2 flex justify-between"><span>Paid Hours</span><b>{f(cs.paidHours)}</b></div>
                {cs.premiumHours > 0 && <div className="mb-2 flex justify-between"><span>Premium Hours</span><b>{f(cs.premiumHours)}</b></div>}
                <div className="grid grid-cols-2 gap-x-4 border-t border-border pt-2 font-bold"><span>COMPENSATIONS</span><span>DEDUCTIONS</span></div>
                {Array.from({ length: rows }, (_, i) => (
                  <div key={i} className="grid grid-cols-2 gap-x-4">
                    <span className="flex justify-between">{cs.comp[i] ? <><span>{cs.comp[i].label}</span><span>{f(cs.comp[i].amount)}</span></> : null}</span>
                    <span className="flex justify-between">{cs.ded[i] ? <><span>{cs.ded[i].label}</span><span>{f(cs.ded[i].amount)}</span></> : null}</span>
                  </div>
                ))}
                <div className="mt-2 grid grid-cols-2 gap-x-4 border-t border-border pt-2 font-bold">
                  <span className="flex justify-between"><span>Total Compensations</span><span>{f(cs.totalComp)}</span></span>
                  <span className="flex justify-between"><span>Total Deductions</span><span>{f(cs.totalDed)}</span></span>
                </div>
                <div className="mt-1 flex justify-between border-t border-border pt-2 text-sm font-extrabold"><span>Net Pay</span><span>{f(cs.net)}</span></div>
              </div>
            );
          })()}

          <div data-testid="stub-lines" className={`space-y-3 ${settings.stubStyle === 'company' ? 'hidden' : ''}`}>
            <Section tone="in" title="الدخل" total={money(incSo)}>
              <ExplainRow tone="in" icon={Wallet} title={settings.basicSalary ? 'الراتب الأساسي (البيسك)' : 'ساعات الدوام (ستريت أور)'}
                subtitle={settings.basicSalary ? 'ثابت كل فترة' : `${n(s.regularHoursSoFar)} ساعة`}
                value={money(baseSo)} soon={money(baseTot)}
                explain={settings.basicSalary
                  ? <>البيسك الذي أدخلتَه ({money(settings.basicSalary)}) يُصرف ثابتاً كل فترة مهما كان عدد أيام دوامك. «حتى اليوم» هو نصيب الأيام التي مضت: {n(s.periodDaysSoFar)} من {n(s.periodDays)} يوماً. لا يُخصم منه إلا الغياب أو الساعات الناقصة.</>
                  : <>ساعات دوامك × سعر الساعة الذي أدخلتَه. أدخل البيسك ليصير الراتب ثابتاً كما في كعب الشيك.</>} />
              {s.byType.map((b) => (
                <ExplainRow key={b.id || 'base'} tone="in" icon={Clock} title={`أوفرتايم ${b.name}`} subtitle={`${n(b.hours)} ساعة × ${n(b.multiplier)}`}
                  value={money(Math.round(b.hours * b.multiplier * (est.rate ?? 0) * 100) / 100)}
                  explain={<>الساعات التي سجّلتَها بنفسك ({n(b.hours)} ساعة) × سعر ساعتك ({money(est.rate)}) × المعامل ({n(b.multiplier)}). المعامل: نظام ٨ ساعات ساعة ونصف، ونظام ١٢ ساعة بساعتها (وفي رمضان ساعة ونصف)، والعطلة الرسمية ساعتان، ويوم الراحة ساعة ونصف.</>} />
              ))}
              {(s.seventhHours > 0 || s.futureBonusWeighted > 0) && (
                <ExplainRow tone="in" icon={Sparkles} title="اليوم السابع" subtitle={`${n(s.seventhHours)} ساعة`}
                  value={money(est.seventhPaySoFar)} soon={money(est.seventhPayTotal)}
                  explain={<>مكافأة تُضاف تلقائياً حين تكمل سبعة أيام دوام متتالية بلا إجازة أو غياب. تُحسب بعدد ساعات يومك ({n(settings.hoursSystem)}) × سعر ساعتك × معامل اليوم. بند مستقل عن الأوفرتايم الذي سجّلتَه.</>} />
              )}
              {(est.allowanceFull.total > 0 || est.allowanceFull.housingCompany > 0) && ([
                ['بدل الشيفت', est.allowanceFull.shift, Briefcase, <>بدل شهري يعتمد على درجتك. يُحسب لك بقدر أيام الفترة التي لم تكن فيها في إجازة، ثم يُوزَّع حسب الطريقة التي اخترتها في «المدخلات».</>],
                ['بدل المواصلات', est.allowanceFull.transport, Car, <>نسبة من البيسك. يُحسب بتناسب أيام الفترة، ويمكنك إطفاؤه من «بدلاتي» إن كان عندك سيارة من الشركة.</>],
                ['بدل السكن', est.allowanceFull.housing, Home, <>نسبة من البيسك مع حد أدنى سنوي، ويُحسب لك لأنك لست ساكناً في سكن الشركة. يُوزَّع يومياً بتناسب أيام الفترة.</>],
                ['بدل السكن', est.allowanceFull.housingCompany, Home, <>بدل سكن كامل يُحسب لك على الورق ثم يُخصم بالمثل لأنك ساكن في سكن الشركة، فلا يغيّر صافيك. نظهره لتعرف كل ما أُضيف وكل ما خُصم.</>],
                ['بدل الخطر', est.allowanceFull.hazard, ShieldAlert, <>نسبة من البيسك لموظفي الأمن، وتظهر لأنك فعّلتَ «أعمل في الأمن».</>],
              ] as [string, number, LucideIcon, ReactNode][]).filter(([, v]) => v > 0).map(([label, v, Icon, why]) => (
                <ExplainRow key={label} tone="in" icon={Icon} title={label} subtitle={`بتناسب ${n(s.periodDays - s.leaveDaysTotal)} من ${n(s.periodDays)} يوماً`}
                  value={money(Math.round(v * est.allowFracSo * 100) / 100)}
                  soon={money(Math.round(v * est.allowFracTot * 100) / 100)} explain={why} />
              ))}
              {est.allowances > 0 && (
                <ExplainRow tone="in" icon={ReceiptText} title="بدلات أخرى" subtitle="من إدخالك" value={money(est.allowances)} explain={<>مبلغ ثابت أدخلتَه أنت في «المدخلات».</>} />
              )}
            </Section>

            <Section tone="out" title="الخصومات" total={`− ${money(dedSo)}`}>
              {est.absenceDeductionSoFar > 0 && (
                <ExplainRow tone="out" icon={UserX} title="خصم غياب" subtitle={`${n(s.deductedDaysSoFar)} يوم`} value={`− ${money(est.absenceDeductionSoFar)}`}
                  explain={<>كل يوم غياب مخصوم (رمز X أو Z) ينقص أجر يوم دوام كامل = ساعات اليوم ({n(settings.hoursSystem)}) × سعر ساعتك. أما الإجازات المدفوعة (L وP وM) فلا تُخصم.</>} />
              )}
              {s.shortHours > 0 && (
                <ExplainRow tone="out" icon={MinusCircle} title="ساعات ناقصة" subtitle={`${n(s.shortHours)} ساعة`} value={`− ${money(est.shortDeduction)}`}
                  explain={<>الساعات التي سجّلتَها «نقصت ساعات» ({n(s.shortHours)}) × سعر ساعتك، وتُخصم من البيسك.</>} />
              )}
              {est.sanedTotal > 0 && (
                <ExplainRow tone="out" icon={ShieldCheck} title="ساند" subtitle="خصم نظامي" value={`− ${money(est.sanedSoFar)}`} soon={`− ${money(est.sanedTotal)}`}
                  explain={<>نسبة نظامية تُحسب من {baseText}. يمكنك تعديل النسبة من «نسبي الخاصة» في المدخلات إن اختلفت عندك.</>} />
              )}
              {est.gosiTotal > 0 && (
                <ExplainRow tone="out" icon={Landmark} title="التأمينات" subtitle="خصم نظامي" value={`− ${money(est.gosiSoFar)}`} soon={`− ${money(est.gosiTotal)}`}
                  explain={<>نسبة نظامية تُحسب من {baseText}. يمكنك تعديل النسبة من «نسبي الخاصة» في المدخلات إن اختلفت عندك.</>} />
              )}
              {est.allowanceFull.housingCompany > 0 && (
                <ExplainRow tone="out" icon={Home} title="سكن الشركة" subtitle="مقابل بدل السكن" value={`− ${money(Math.round(est.allowanceFull.housingCompany * est.allowFracSo * 100) / 100)}`}
                  soon={`− ${money(Math.round(est.allowanceFull.housingCompany * est.allowFracTot * 100) / 100)}`}
                  explain={<>لأنك ساكن في سكن الشركة يُخصم بدل السكن المضاف بالمثل، فصافي أثره عليك صفر.</>} />
              )}
              {est.homeLoan > 0 && (
                <ExplainRow tone="out" icon={Home} title="هوم لون" subtitle="قسط شهري" value={`− ${money(loanSo)}`} soon={`− ${money(est.homeLoan)}`}
                  explain={<>نسبة من البيسك تُخصم شهرياً لأنك فعّلتَ «هوم لون». «حتى اليوم» هو نصيب الأيام الماضية من الفترة.</>} />
              )}
              {est.savings > 0 && (
                <ExplainRow tone="out" icon={PiggyBank} title="ادخار" subtitle="من إدخالك" value={`− ${money(savSo)}`} soon={`− ${money(est.savings)}`}
                  explain={<>المبلغ الشهري الذي أدخلتَه أنت. حتى اليوم هو نصيب الأيام الماضية.</>} />
              )}
              {est.deductions > 0 && (
                <ExplainRow tone="out" icon={ReceiptText} title="خصومات أخرى" subtitle="من إدخالك" value={`− ${money(est.deductions)}`} explain={<>مبلغ ثابت أدخلتَه أنت في «المدخلات».</>} />
              )}
              {dedSo === 0 && est.sanedTotal === 0 && est.gosiTotal === 0 && <div className="px-4 py-3 text-xs text-muted-foreground">لا خصومات مفعّلة. اختر خصوماتك من «المدخلات».</div>}
            </Section>

            <div className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3" data-testid="gross-row">
              <span className="font-bold">إجمالي الراتب قبل الخصومات</span>
              <span className="text-left">
                <span className="block text-base font-extrabold">{money(incSo)}</span>
                <span className="block text-[10px] text-muted-foreground">المتوقع {money(incTot)}</span>
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-primary/10 px-4 py-3" data-testid="net-row">
              <span className="font-bold">الصافي: ما سينزل في حسابك</span>
              <span className="text-left">
                <span className="block text-lg font-extrabold text-primary">{money(est.netSoFar)}</span>
                <span className="block text-[10px] text-muted-foreground" data-testid="line-soon">المتوقع {money(est.netProjected)}</span>
              </span>
            </div>
          </div>

          <InfoCard title="كيف يُحسب سعر ساعتك؟" testid="rate-card">
            <p className="text-[12px] leading-relaxed text-foreground/85">
              سعر الساعة = البيسك السنوي ÷ ساعات السنة. سعر ساعتك الآن <b>{money(est.rate)}</b>. يُستعمل في الأوفرتايم واليوم السابع وخصم الغياب والساعات الناقصة.
              {rawSettings.hourlyRate ? ' (أنت أدخلتَ السعر يدوياً.)' : ' وتستطيع تثبيته بيدك من «المدخلات».'}
            </p>
          </InfoCard>
        </>)}

        {(payroll.length > 0 || personal.stub || personal.salary) && (
          <InfoCard title={payroll.length > 0 ? 'مواعيد الشركة' : 'مواعيدك (من إدخالك)'} testid="company-dates">
            <div className="space-y-1">
              {payroll.length > 0 ? (<>
                <DateRow label={monthMode ? 'نهاية الفترة' : 'الكت أوف'} u={cutoffUp} />
                <DateRow label="كعب الشيك" u={next.stub ?? personal.stub} />
                <DateRow label="الراتب" u={next.salary ?? personal.salary} />
                {(payroll.find((e) => (monthMode ? (e.salaryDate ?? '').slice(0, 7) === cur.to.slice(0, 7) : e.periodEnd === cur.to)))?.note && (
                  <div className="pt-1 text-[11px] text-muted-foreground" data-testid="payroll-note">{payroll.find((e) => (monthMode ? (e.salaryDate ?? '').slice(0, 7) === cur.to.slice(0, 7) : e.periodEnd === cur.to))!.note}</div>
                )}
              </>) : (<>
                <DateRow label={monthMode ? 'نهاية الفترة' : 'الكت أوف'} u={nextOccurrence(today, settings.cutoffDay)} />
                <DateRow label="كعب الشيك" u={personal.stub} />
                <DateRow label="الراتب" u={personal.salary} />
              </>)}
            </div>
          </InfoCard>
        )}

        {nextEst && (
          <InfoCard title={`الفترة القادمة (${fmtDate(nextPeriod.from)} – ${fmtDate(nextPeriod.to)}) — متوقع`} testid="next-forecast">
            <div className="space-y-1">
              <Line label="أيام دوام" value={n(nextSum.workDaysTotal)} />
              <Line label="يوم سابع متوقع" value={`${n(nextSeventh)} يوم`} />
              <Line label="إجمالي متوقع" value={money(nextEst.grossProjected)} />
              <Line bold label="صافي متوقع" value={money(nextEst.netProjected)} />
            </div>
          </InfoCard>
        )}

        {rows.length > 0 && (
          <Collapsible title="راتبك يوماً بيوم" testid="daily">
            <div className="max-h-72 space-y-1 overflow-auto">
              {[...rows].reverse().map((r) => (
                <div key={r.date} className="flex items-center justify-between border-b border-border/50 py-1 text-sm">
                  <div>
                    <span className="font-semibold">{format(parseISO(r.date), 'EEE d', { locale: ar })}</span>
                    <span className="mr-2 text-xs text-muted-foreground">{r.leave ? `${r.leave} Time` + (r.straightHours === 0 && r.worked ? ' (مخصوم)' : '') : r.worked ? `دوام ${n(r.straightHours)}س` : 'راحة'}</span>
                    {r.bonusHours > 0 && <span className="mr-2 text-xs text-primary">+{n(r.bonusHours)}س اليوم السابع</span>}
                    {r.overtimeHours > 0 && (
                      <span className="mr-2 text-xs text-primary">+{n(r.overtimeHours)}س أوفرتايم{r.overtimeLabel && r.overtimeLabel !== 'عادي' ? ` (${r.overtimeLabel})` : ''} · ×{n(r.overtimeMult)}</span>
                    )}
                    {r.shortHours > 0 && <span className="mr-2 text-xs font-bold text-destructive">−{n(r.shortHours)}</span>}
                  </div>
                  <div className="text-left">
                    <div className="font-semibold">{money(r.amount)}</div>
                    {r.cumulative != null && <div className="text-[11px] text-muted-foreground">المجموع {n(r.cumulative)}</div>}
                  </div>
                </div>
              ))}
            </div>
          </Collapsible>
        )}

        {p && pending && (
          <InfoCard title={`الفترة المنتهية (${fmtDate(pending.from)} – ${fmtDate(pending.to)}) — لم يُصرف راتبها`} testid="pending-period">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Mini label="أيام" value={n(p.workDaysTotal)} />
              <Mini label="ساعات" value={n(p.regularHoursTotal)} />
              <Mini label="أوفرتايم" value={n(p.overtimeHours)} />
            </div>
            {estP && estP.rate != null && (
              <div className="mt-2 space-y-0.5 text-sm">
                <div>الأساسي: <b>{money(estP.straightPayTotal)}</b> · أوفرتايم: <b>{money(estP.overtimePay)}</b></div>
                <div>المتوقع (صافي): <b>{money(estP.netProjected)}</b></div>
              </div>
            )}
          </InfoCard>
        )}

        {checkEst && checkEst.netProjected != null && (
          <InfoCard title="قارن بكعب الشيك الرسمي" testid="stub-check">
            <label className="text-xs text-muted-foreground">صافي كعب الشيك الفعلي (ريال)</label>
            {numField(actual ?? null, (x) => {
              const next = { ...settings.stubChecks };
              if (x == null) delete next[checkKey]; else next[checkKey] = x;
              onUpdateSettings({ stubChecks: next });
            }, { min: '0', step: '0.01' })}
            {actual != null && (() => {
              const diff = Math.round((actual - checkEst.netProjected!) * 100) / 100;
              return (
                <div className={`mt-2 text-sm font-semibold ${diff === 0 ? 'text-primary' : 'text-destructive'}`}>
                  {diff === 0 ? 'مطابق لتقديرك' : diff > 0 ? `الفعلي أعلى من تقديرك بـ ${n(diff)} ريال` : `الفعلي أقل من تقديرك بـ ${n(-diff)} ريال — قارن البنود بكعبك وراجع المبرمج`}
                </div>
              );
            })()}
          </InfoCard>
        )}

        <Collapsible title="لماذا قد يختلف عن كعبي الرسمي؟" testid="why-differ">
          <ul className="list-disc space-y-1.5 pr-5">
            <li>التطبيق يحسب مما سجّلتَه أنت فقط؛ ما لم تسجّله لا يظهر.</li>
            <li>التسويات والفروقات الرجعية (Retro) التي تضيفها الشركة لا يعرفها التطبيق.</li>
            <li>النسب وطريقة توزيع البدلات تقريبية، وتستطيع تعديلها من «المدخلات».</li>
            <li>التقريب بالريال قد يعطي فرقاً صغيراً.</li>
            <li>كعب الشيك الرسمي هو المرجع النهائي دائماً. وأي ملاحظة على الحساب راجع فيها المبرمج.</li>
          </ul>
        </Collapsible>
      </>)}

      {tab === 'leaves' && (
        <div className="space-y-3" data-testid="leaves-tab">
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="text-sm font-semibold">إضافة إجازة أو غياب من تاريخ إلى تاريخ</div>
            <p className="text-xs text-muted-foreground">تُسجَّل لكل يوم في التقويم، وتُخصم نسبتها من البدلات. يمكنك إضافة عدة فترات خلال السنة.</p>
            <select aria-label="نوع الإجازة" className="w-full rounded-lg border border-border bg-background p-2 text-sm"
              value={leaveForm.code} onChange={(e) => setLeaveForm({ ...leaveForm, code: e.target.value as LeaveCode })}>
              {LEAVE_TYPES.map((l) => <option key={l.code} value={l.code}>{l.code} Time — {l.label}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-xs">من</label><Input type="date" aria-label="من تاريخ" value={leaveForm.from} onChange={(e) => setLeaveForm({ ...leaveForm, from: e.target.value, to: leaveForm.to || e.target.value })} /></div>
              <div><label className="text-xs">إلى</label><Input type="date" aria-label="إلى تاريخ" value={leaveForm.to} min={leaveForm.from} onChange={(e) => setLeaveForm({ ...leaveForm, to: e.target.value })} /></div>
            </div>
            <button data-testid="leave-add" disabled={!leaveForm.from || !leaveForm.to || leaveForm.to < leaveForm.from || !onSetLeaveRange}
              onClick={() => { onSetLeaveRange!(leaveForm.from, leaveForm.to, leaveForm.code); setLeaveForm({ ...leaveForm, from: '', to: '' }); }}
              className="w-full rounded-lg bg-primary py-2 text-sm text-primary-foreground disabled:opacity-50">حفظ الإجازة</button>
          </div>
          <div className="rounded-xl border border-border bg-card p-3 space-y-1.5">
            <div className="text-xs text-muted-foreground">إجازاتك المسجّلة ({n(leaveDaysTotalYear)} يوم)</div>
            {leaveRanges.length === 0 && <div className="text-sm text-muted-foreground">لا شيء مسجّل.</div>}
            {leaveRanges.map((r) => (
              <div key={r.from + r.code} className="flex items-center justify-between text-sm rounded-lg bg-secondary/50 px-3 py-1.5">
                <span>{r.code} Time · {fmtDate(r.from)}{r.to !== r.from ? ` – ${fmtDate(r.to)}` : ''} ({n(r.days)} يوم)</span>
                <button aria-label="حذف الإجازة" onClick={() => onSetLeaveRange?.(r.from, r.to, null)}><Trash2 className="w-4 h-4 text-destructive" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'archive' && (() => {
        const list = Object.values(archive.items).sort((a, b) => b.to.localeCompare(a.to));
        const years = [...new Set(list.map((x) => x.to.slice(0, 4)))];
        return (
          <div className="space-y-3" data-testid="archive-tab">
            <div className="rounded-2xl border border-border bg-card p-3" data-testid="archive-months">
              <div className="mb-2 text-sm font-bold">مدة الاحتفاظ بالكشوف</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[3, 6, 12, 24].map((m) => (
                  <button key={m} onClick={() => onUpdateSettings({ archiveMonths: m })} aria-pressed={(rawSettings.archiveMonths ?? 12) === m}
                    className={`rounded-xl border py-2 text-xs font-bold ${(rawSettings.archiveMonths ?? 12) === m ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
                    {n(m)} شهراً
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">الأقدم يُحذف تلقائياً من جوالك ليبقى التطبيق خفيفاً.</p>
            </div>
            <p className="text-xs text-muted-foreground">يصدر كشف كل فترة تلقائياً بعد الكت أوف ويُحفظ على جوالك كما صدر، ولا يتغير بتعديل إعداداتك. اضغط أي فترة لتفتح كشفها.</p>
            {list.length === 0 && <div className="rounded-xl border border-dashed border-border p-4 text-sm">لا فترات منتهية محفوظة بعد. تظهر هنا بعد انتهاء أول فترة (يلزم سعر الساعة أو البيسك).</div>}
            {years.map((y) => {
              const ys = list.filter((x) => x.to.startsWith(y));
              const total = ys.reduce((a, x) => a + (x.net ?? 0), 0);
              const ot = ys.reduce((a, x) => a + x.overtimeHours, 0);
              return (
                <div key={y} className="rounded-xl border border-border bg-card p-3 space-y-2">
                  <div className="flex justify-between font-bold"><span>{y}</span><span className="text-primary">{money(total)}</span></div>
                  <div className="text-[11px] text-muted-foreground">{n(ys.length)} فترة · {n(ot)} ساعة أوفرتايم فعلية</div>
                  {ys.map((x) => (
                    <button key={x.to} type="button" data-testid="archive-item" onClick={() => setDocOf(x)} className="flex w-full items-center justify-between border-t border-border/50 pt-1.5 text-right text-sm active:bg-secondary/40">
                      <div>
                        <div className="font-semibold">{fmtDate(x.from)} – {fmtDate(x.to)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {n(x.days)} يوم · أوفرتايم {n(x.overtimeHours)}س{x.seventhHours > 0 ? ` · سابع ${n(x.seventhHours)}س` : ''} · بدلات {n(x.allowances)} · خصومات {n(x.deductions)}
                        </div>
                      </div>
                      <div className="font-semibold">{money(x.net)}</div>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        );
      })()}

      {tab === 'help' && (
        <div className="space-y-3" data-testid="help">
          <div className="rounded-xl border border-border bg-card p-3 space-y-1">
            <div className="text-xs text-muted-foreground">المعاملات (نظام {n(settings.hoursSystem)} ساعة)</div>
            <Line label="ساعة الدوام (ستريت أور)" value={`×${n(1)}`} />
            <Line label="أوفرتايم عادي" value={`×${n(baseMultiplier(settings.hoursSystem))}`} />
            <Line label="أوفرتايم في يوم الراحة" value={`×${n(OFF_DAY_MULTIPLIER)}`} />
            {settings.hoursSystem === 12 && <Line label="أوفرتايم في رمضان" value={`×${n(RAMADAN_MULTIPLIER)}`} />}
            {settings.dayTypes.map((d) => <Line key={d.id} label={d.name} value={`×${n(d.multiplier)}`} />)}
            <Line label="ساعة ناقصة" value="−١" red />
          </div>
          <HelpList title="الأوفرتايم والناقص" items={[
            'اضغط اليوم ثم «اشتغلت أوفرتايم» ثم «حفظ».',
            '٨ ساعات: الساعة بساعة ونصف. ١٢ ساعة: الساعة بساعتها.',
            'العطلة الرسمية ×٢ وتغلب غيرها.',
            'الشغل في يوم الراحة ×١٫٥.',
            '«نقصت ساعات»: تُخصم الساعة من البيسك بسعرها.',
          ]} />
          <HelpList title="اليوم السابع" items={[
            'بند مستقل عن الأوفرتايم.',
            'يُضاف تلقائياً عند إكمال ٧ أيام دوام متتالية.',
            'أي إجازة أو غياب في الأيام السبعة يلغيه.',
          ]} />
          <HelpList title="رموز الإجازة" items={LEAVE_TYPES.map((l) => `${l.code} Time: ${l.label}`)} />
          <HelpList title="البدلات والخصومات" items={[
            'بدل الشيفت يعتمد على درجتك.',
            'بدل المواصلات والسكن وبدل الخطر تُحسب من البيسك.',
            'من يسكن في سكن الشركة لا يُحسب له بدل السكن.',
            'من عنده سيارة من الشركة يطفئ بدل المواصلات.',
            'ساند والتأمينات يُخصمان من الأجر الخاضع للاشتراك.',
            'سعر الساعة يُحسب من البيسك.',
            'اختر في «المدخلات» ما ينطبق عليك فقط.',
          ]} />
          <HelpList title="تنبيه" items={[
            'الأرقام تقديرية للمراجعة فقط، وأي ملاحظة راجع فيها المبرمج.',
            'كعب الشيك الرسمي من الشركة هو المرجع.',
            'كل مدخلاتك تبقى على جوالك.',
          ]} />
        </div>
      )}

      {tab === 'rules' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-muted-foreground">مدخلاتك — تحت مسؤوليتك، وتبقى على جهازك.</div>
              <button onClick={() => onUpdateSettings({ setupDone: false })} className="text-xs text-primary font-semibold" data-testid="rerun-wizard">أعد الأسئلة</button>
            </div>
            <div>
              <div className="text-sm font-semibold mb-2">نظام الدوام</div>
              <div className="flex gap-2">
                {([8, 12] as HoursSystem[]).map((h) => (
                  <button key={h} disabled={h === 12 && !HOURS_12_AVAILABLE} onClick={() => onUpdateSettings({ hoursSystem: h })}
                    className={`flex-1 rounded-lg border p-2 text-sm disabled:opacity-50 ${settings.hoursSystem === h ? 'bg-primary text-primary-foreground border-primary' : 'border-border'}`}>
                    {n(h)} ساعة {h === 12 ? (HOURS_12_AVAILABLE ? '(الأوفرتايم بساعته)' : '(غير متاح مؤقتاً)') : '(ساعة ونصف)'}
                  </button>
                ))}
              </div>
              {!HOURS_12_AVAILABLE && <p data-testid="hours12-off" className="text-[11px] text-muted-foreground mt-1">نظام ١٢ ساعة غير متاح مؤقتاً حتى نعتمد حساباته من جدول الشركة، والحساب الآن على نظام ٨ ساعات.</p>}
            </div>
            <div className="space-y-3 rounded-lg border border-border/60 p-3" data-testid="allowance-inputs">
              <div className="text-sm font-semibold">الراتب الأساسي والبدلات</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold">البيسك سالاري (ريال/شهر)</label>
                  {numField(rawSettings.basicSalary, (x) => onUpdateSettings({ basicSalary: x }), { min: '0', step: '1' })}
                </div>
                <div>
                  <label className="text-xs font-semibold">الدرجة (القريد كود)</label>
                  {numField(rawSettings.grade, (x) => onUpdateSettings({ grade: x == null ? null : Math.round(x) }), { min: '0', max: '30', step: '1' })}
                </div>
              </div>
              <label className="flex items-center justify-between text-sm">
                ساكن في سكن الشركة (يُلغى بدل السكن)
                <input type="checkbox" checked={rawSettings.livesInHousing} onChange={(e) => onUpdateSettings({ livesInHousing: e.target.checked })} />
              </label>
              <label className="flex items-center justify-between text-sm">
                أعمل في الأمن (سيكيوريتي)
                <input data-testid="security-toggle" type="checkbox" checked={rawSettings.security} onChange={(e) => onUpdateSettings({ security: e.target.checked })} />
              </label>
              <div>
                <label className="text-xs font-semibold">ادخار شهري (ريال، إن وجد)</label>
                {numField(rawSettings.savings, (x) => onUpdateSettings({ savings: x }), { min: '0', step: '1' })}
              </div>
              <div data-testid="allow-choices" className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="text-sm font-semibold">بدلاتي (فعّل ما تستلمه)</div>
                <Toggle label="بدل الشيفت" checked={rawSettings.allowShift} onChange={(v) => onUpdateSettings({ allowShift: v })} testid="allow-shift" />
                <Toggle label="بدل المواصلات (أطفئه إن عندك سيارة من الشركة)" checked={rawSettings.allowTransport} onChange={(v) => onUpdateSettings({ allowTransport: v })} testid="allow-transport" />
                <Toggle label="بدل السكن" checked={rawSettings.allowHousing && !rawSettings.livesInHousing} disabled={rawSettings.livesInHousing}
                  note={rawSettings.livesInHousing ? 'مقفل: أنت ساكن في سكن الشركة' : undefined} onChange={(v) => onUpdateSettings({ allowHousing: v })} testid="allow-housing" />
                <Toggle label="بدل الخطر (للأمن)" checked={rawSettings.security} onChange={(v) => onUpdateSettings({ security: v })} testid="allow-hazard" />
              </div>
              <div data-testid="rate-overrides" className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="text-sm font-semibold">نسبي الخاصة</div>
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-muted-foreground">القيم الحالية هي الافتراضية. عدّل أي نسبة تختلف عندك.</p>
                  {Object.keys(rawSettings.rateOverrides ?? {}).length > 0 && (
                    <button onClick={() => onUpdateSettings({ rateOverrides: {} })} className="whitespace-nowrap text-[11px] font-bold text-primary" data-testid="rates-reset">رجوع للافتراضي</button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([['transportPct', 'المواصلات %'], ['housingPct', 'السكن %'], ['hazardPct', 'الخطر %'], ['sanedPct', 'ساند %'], ['gosiPct', 'التأمينات %'], ['homeLoanPct', 'الهوم لون %']] as [OverridableRate, string][]).map(([k, label]) => (
                    <div key={k}>
                      <label className="text-xs font-semibold">{label}</label>
                      <Input type="number" inputMode="decimal" min="0" step="0.01" data-testid={`rate-${k}`}
                        value={rawSettings.rateOverrides?.[k] ?? (k === 'sanedPct' ? '' : rulesProp[k])}
                        placeholder={k === 'sanedPct' ? 'حسب التطبيق' : undefined}
                        onChange={(e) => {
                          const next = { ...(rawSettings.rateOverrides ?? {}) };
                          if (e.target.value === '') delete next[k]; else next[k] = Math.max(0, parseFloat(e.target.value) || 0);
                          onUpdateSettings({ rateOverrides: next });
                        }} />
                    </div>
                  ))}
                </div>
              </div>
              <div data-testid="deduct-choices" className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="text-sm font-semibold">خصوماتي (فعّل ما يُخصم منك)</div>
                <Toggle label="ساند" checked={rawSettings.deductSaned} onChange={(v) => onUpdateSettings({ deductSaned: v })} testid="deduct-saned" />
                <Toggle label="التأمينات" checked={rawSettings.deductGosi} onChange={(v) => onUpdateSettings({ deductGosi: v })} testid="deduct-gosi" />
                <Toggle label="هوم لون" checked={rawSettings.homeLoan} onChange={(v) => onUpdateSettings({ homeLoan: v })} testid="deduct-loan" />
                {rawSettings.homeLoan && (() => {
                  const bal = rawSettings.homeLoanBalance;
                  const usual = rawSettings.basicSalary ? Math.round(rawSettings.basicSalary * rulesProp.homeLoanPct) / 100 : 0;
                  const po = loanPayoff(usual, bal);
                  return (
                    <div data-testid="loan-balance" className="rounded-lg bg-muted/40 p-2 space-y-2">
                      <div className="text-[11px] text-muted-foreground">لإيقاف الخصم عند السداد: أدخل «HOP Balance» وتاريخه (as of) من آخر كعب لك.</div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder="الرصيد" data-testid="loan-amount"
                          value={bal?.amount ?? ''} onChange={(e) => onUpdateSettings({ homeLoanBalance: e.target.value === '' ? null : { amount: Number(e.target.value), asOf: bal?.asOf ?? '' } })} />
                        <Input type="date" data-testid="loan-asof" value={bal?.asOf ?? ''}
                          onChange={(e) => onUpdateSettings({ homeLoanBalance: bal ? { ...bal, asOf: e.target.value } : { amount: 0, asOf: e.target.value } })} />
                      </div>
                      {po && <div data-testid="loan-payoff" className="text-[11px]">آخر خصم متوقع: <b>{po.lastMonth}</b> ({po.count} أقساط، الأخير {po.lastAmount} ريال)</div>}
                    </div>
                  );
                })()}
              </div>
              <div>
                <div className="text-sm font-semibold mb-1">كيف تُوزَّع البدلات على أيام الفترة؟</div>
                <p className="text-[11px] text-muted-foreground mb-2">لا نعرف طريقة الشركة بالضبط، فاختر الأقرب لكعب شيكك. أي خطأ فيها تقديري فقط.</p>
                {([
                  ['period', 'على أيام الفترة', 'البدل ÷ عدد أيام الفترة (٢٨–٣١). كل يوم إجازة ينقص يوماً من البدلات.'],
                  ['workdays', 'على أيام الدوام', 'البدل ÷ أيام الدوام فقط (بدون أيام الراحة). تنقص أيام الدوام التي سقطت بإجازة.'],
                  ['hours', 'على ساعات الفترة', 'البدل ÷ ساعات الدوام. يزيد إذا اشتغلت أوفرتايم، وينقص بالغياب والإجازة.'],
                ] as [AllowanceMethod, string, string][]).map(([id, title, desc]) => (
                  <label key={id} className={`block rounded-lg border p-2 mb-1.5 text-sm ${rawSettings.allowanceMethod === id ? 'border-primary bg-primary/10' : 'border-border'}`}>
                    <input type="radio" name="allowance-method" className="ml-2" checked={rawSettings.allowanceMethod === id} onChange={() => onUpdateSettings({ allowanceMethod: id })} />
                    <b>{title}</b><div className="text-[11px] text-muted-foreground">{desc}</div>
                  </label>
                ))}
              </div>
              <div data-testid="overtime-base">
                <div className="text-sm font-semibold mb-1">على أي أساس تُحسب ساعة الأوفرتايم؟</div>
                <p className="text-[11px] text-muted-foreground mb-2">«مع البدلات» يرفع سعر ساعة الأوفرتايم واليوم السابع، فيزيد مجموعك عن «البيسك فقط». (لا يعمل إن أدخلتَ سعر الساعة يدوياً.)</p>
                {([
                  ['basic', 'البيسك فقط (الافتراضي)'],
                  ['basic_allow', 'البيسك مع البدلات'],
                ] as ['basic' | 'basic_allow', string][]).map(([id, title]) => (
                  <label key={id} className={`block rounded-lg border p-2 mb-1.5 text-sm ${(rawSettings.overtimeBase ?? 'basic') === id ? 'border-primary bg-primary/10' : 'border-border'}`}>
                    <input type="radio" name="overtime-base" className="ml-2" checked={(rawSettings.overtimeBase ?? 'basic') === id} onChange={() => onUpdateSettings({ overtimeBase: id })} />
                    {title}
                    <div className="text-[11px] text-muted-foreground">سعر ساعة الأوفرتايم: {money(otRates[id])}</div>
                  </label>
                ))}
              </div>
              <AnnualPaymentsEditor
                items={rawSettings.annualPayments ?? []}
                basic={rawSettings.basicSalary}
                onChange={(list) => onUpdateSettings({ annualPayments: list })}
              />
              <div data-testid="deduction-base">
                <div className="text-sm font-semibold mb-1">على أي أساس يُخصم ساند والتأمينات؟</div>
                <p className="text-[11px] text-muted-foreground mb-2">هذا الخيار يغيّر <b>مبلغ الخصم</b> فقط، ولا يزيد راتبك: كلما شمل الأساس بنوداً أكثر زاد الخصم وقلّ صافيك. بدلاتك تدخل في راتبك في كل الأحوال.</p>
                {([
                  ['basic', 'الأجر الخاضع للاشتراك (الافتراضي)'],
                  ['basic_allow', 'البيسك مع البدلات'],
                  ['basic_allow_ot', 'البيسك والبدلات والأوفرتايم'],
                ] as [DeductionBase, string][]).map(([id, title]) => {
                  const alt = estimatePay(s, { ...settings, deductionBase: id }, rules);
                  const cut = alt.sanedTotal + alt.gosiTotal;
                  return (
                    <label key={id} className={`block rounded-lg border p-2 mb-1.5 text-sm ${rawSettings.deductionBase === id ? 'border-primary bg-primary/10' : 'border-border'}`}>
                      <input type="radio" name="deduction-base" className="ml-2" checked={rawSettings.deductionBase === id} onChange={() => onUpdateSettings({ deductionBase: id })} />
                      {title}
                      <div className="text-[11px] text-muted-foreground">خصم ساند والتأمينات بهذا الأساس: {money(cut)}</div>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold">سعر الساعة — ستريت أور (ريال)</label>
              {numField(rawSettings.hourlyRate, (x) => onUpdateSettings({ hourlyRate: x }), { min: '0', step: '0.01' })}
              <p className="text-[11px] text-muted-foreground mt-1">اتركه فارغاً ليُحسب تلقائياً من البيسك ÷ {n(rules.hourDivisor)} ساعة{settings.hourlyRate && !rawSettings.hourlyRate ? ` (الآن ${n(settings.hourlyRate)} ريال)` : ''}.</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold">نهاية الفترة</label>
                <label className="flex items-center gap-1.5 text-xs" data-testid="cutoff-month-end">
                  <input type="checkbox" checked={settings.cutoffDay === 0} onChange={(e) => onUpdateSettings({ cutoffDay: e.target.checked ? 0 : 15 })} />
                  آخر الشهر
                </label>
                {settings.cutoffDay !== 0 && (
                  <Input type="number" min="1" max="28" value={settings.cutoffDay} disabled={announced}
                    onChange={(e) => onUpdateSettings({ cutoffDay: parseInt(e.target.value) || 15 })} />
                )}
              </div>
              <div>
                <label className="text-xs font-semibold">يوم كعب الشيك</label>
                {numField(settings.stubDay, (x) => onUpdateSettings({ stubDay: x == null ? null : Math.min(28, Math.max(1, Math.round(x))) }), { min: '1', max: '28', disabled: announced })}
              </div>
              <div>
                <label className="text-xs font-semibold">يوم الراتب</label>
                {numField(settings.salaryDay, (x) => onUpdateSettings({ salaryDay: x == null ? null : Math.min(28, Math.max(1, Math.round(x))) }), { min: '1', max: '28', disabled: announced })}
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {announced ? 'مواعيد الشركة معلنة، فهي المعتمدة وهذه الخانات مقفلة.' : 'أدخل مواعيدك بنفسك وتتحمل مسؤوليتها، وتظهر في تطبيقك أنت فقط. وإن أُعلنت مواعيد الشركة فهي المعتمدة.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold">بدلات ثابتة للفترة (ريال)</label>
                {numField(settings.allowances, (x) => onUpdateSettings({ allowances: x }), { min: '0', step: '0.01' })}
              </div>
              <div>
                <label className="text-xs font-semibold">خصومات ثابتة (تأمينات…)</label>
                {numField(settings.deductions, (x) => onUpdateSettings({ deductions: x }), { min: '0', step: '0.01' })}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-1">أيام العطل (عيد، يوم وطني، تأسيس، إجازة طويلة)</div>
              <p className="text-xs text-muted-foreground mb-2">الأوفرتايم في هذه التواريخ يُحسب بمعامل العطلة تلقائياً.</p>
              <div className="space-y-1.5">
                {[...settings.holidays].sort((x, y) => x.date.localeCompare(y.date)).map((h) => (
                  <div key={h.date} className="flex items-center justify-between text-sm rounded-lg bg-secondary/50 px-3 py-1.5">
                    <span>{h.name} — {fmtDate(h.date)}</span>
                    <button aria-label="حذف العطلة" onClick={() => onUpdateSettings({ holidays: settings.holidays.filter((x) => x.date !== h.date) })}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center gap-2">
                  <Input type="date" aria-label="تاريخ العطلة" value={newHol.date} onChange={(e) => setNewHol({ ...newHol, date: e.target.value })} />
                  <Input placeholder="الاسم" aria-label="اسم العطلة" value={newHol.name} onChange={(e) => setNewHol({ ...newHol, name: e.target.value })} />
                  <button
                    aria-label="إضافة عطلة"
                    disabled={!newHol.date}
                    onClick={() => {
                      onUpdateSettings({
                        holidays: [...settings.holidays.filter((x) => x.date !== newHol.date), { date: newHol.date, name: newHol.name.trim() || 'عطلة' }],
                      });
                      setNewHol({ date: '', name: '' });
                    }}
                    className="rounded-lg bg-primary text-primary-foreground p-2 disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-1">أنواع الأيام الخاصة ومعاملاتها</div>
              <p className="text-xs text-muted-foreground mb-2">تظهر في قائمة «نوع اليوم» عند تسجيل الأوفرتايم.</p>
              <div className="space-y-2">
                {settings.dayTypes.map((d) => (
                  <div key={d.id} className="flex items-center gap-2">
                    <Input value={d.name} onChange={(e) => updateType(d.id, { name: e.target.value })} />
                    <Input className="w-20" type="number" min="1" step="0.25" value={d.multiplier}
                      onChange={(e) => updateType(d.id, { multiplier: parseFloat(e.target.value) || 1 })} />
                    <button aria-label="حذف النوع" onClick={() => onUpdateSettings({ dayTypes: settings.dayTypes.filter((x) => x.id !== d.id) })}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => onUpdateSettings({ dayTypes: [...settings.dayTypes, { id: `t${Date.now()}`, name: 'نوع جديد', multiplier: 2 }] })}
                  className="flex items-center gap-1 text-sm text-primary font-semibold"
                >
                  <Plus className="w-4 h-4" /> إضافة نوع
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            هذه القواعد دليل إرشادي لمساعدتك على المراجعة، والمدخلات من مسؤوليتك. قواعد شركتك الرسمية هي المرجع.
          </p>
        </div>
      )}
      <StubDocument snap={docOf} onClose={() => setDocOf(null)} />
      </>)}
    </div>
  );
}

function Toggle({ label, checked, onChange, disabled, note, testid }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; note?: string; testid?: string }) {
  return (
    <label className={`flex items-center justify-between gap-2 text-sm ${disabled ? 'opacity-50' : ''}`}>
      <span>{label}{note && <span className="block text-[11px] text-muted-foreground">{note}</span>}</span>
      <input data-testid={testid} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function HelpList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="text-sm font-bold mb-1.5">{title}</div>
      <ul className="list-disc pr-5 space-y-1 text-[13px] leading-relaxed">
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </div>
  );
}

function Line({ label, value, bold, soon, red }: { label: string; value: string; bold?: boolean; soon?: string; red?: boolean }) {
  return (
    <div className={`flex justify-between items-start text-sm ${bold ? 'font-bold' : ''}`}>
      <span>{label}</span>
      <span className="text-left">
        <span className={bold ? 'text-primary' : red ? 'font-bold text-destructive' : 'font-semibold'}>{value}</span>
        {soon && soon !== value && <span className="block text-[10px] font-normal text-muted-foreground" data-testid="line-soon">المتوقع {soon}</span>}
      </span>
    </div>
  );
}

function DateRow({ label, u }: { label: string; u: { date: string; daysLeft: number } | null }) {
  return (
    <div className="flex justify-between text-sm">
      <span>{label}</span>
      <span className="font-semibold">
        {u ? `${fmtDate(u.date)} — ${u.daysLeft === 0 ? 'اليوم' : `بعد ${n(u.daysLeft)} يوم`}` : '—'}
      </span>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary/50 p-2">
      <div className="text-lg font-bold">{value}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${accent ? 'bg-primary/10 border-primary/30' : 'bg-card border-border'}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
}
