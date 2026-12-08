import { L, dfLocale, isEN } from '@/i18n/L';
import { useEffect, useMemo, useState } from 'react';
import { loanPayoff } from '@/utils/homeLoan';
import { buildCompanyStub } from '@/utils/companyStub';
import { CompanyStubView } from '@/components/pay/CompanyStubView';
import { StubImportPanel } from '@/components/pay/StubImportPanel';
import { format, parseISO, differenceInCalendarDays } from 'date-fns';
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
import { PayrollEntry, getPeriodFromCalendar, getPendingPeriod, nextDates, isStubDay, applyCutoffSource } from '@/utils/payrollCalendar';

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

const fmtDate = (k: string) => format(parseISO(k), 'd MMMM', { locale: dfLocale });
// أرقام غربية كما في كعب الراتب الرسمي (لتسهل المقارنة)؛ المبالغ بخانتين عشريتين
const n = (x: number) => (Math.round(x * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
const m2 = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function PayPeriodPage({ logs, config, group, settings: rawSettings, onUpdateSettings, payroll = [], leaves, rules: rulesProp = DEFAULT_PAY_RULES, onSetLeaveRange }: Props) {
  const [tab, setTab] = useState<'stub' | 'rules' | 'leaves' | 'archive' | 'help'>('stub');
  const archive = useStubArchive();
  const [docOf, setDocOf] = useState<StubSnapshot | null>(null);
  useEffect(() => { archive.prune(rawSettings.archiveMonths ?? 12); }, [rawSettings.archiveMonths]);
  // القواعد محسومة من كعوب الراتب: لا خيارات للمستخدم فيها (النسب، أساس الخصم والعمل الإضافي، توزيع البدلات، سعر الساعة)
  const rules = rulesProp;
  const eff = useMemo(() => {
    const fixed = { ...rawSettings, hourlyRate: null, rateOverrides: {}, allowanceMethod: 'period' as AllowanceMethod, deductionBase: 'basic' as DeductionBase, overtimeBase: 'basic' as const };
    return { ...fixed, hourlyRate: effectiveRate(fixed, rules), overtimeRate: null as number | null };
  }, [rawSettings, rules]);
  const settings = eff;
  const dayHours = useMemo<DayHours>(() => {
    const m: DayHours = {};
    for (const [k, o] of Object.entries(config.overrides ?? {})) if (o.type !== 'off') m[k] = HOURS_12_AVAILABLE ? o.hours : 8;
    return m;
  }, [config.overrides]);
  const isWork = (d: Date) => getShiftForDate(d, group, config) !== 'off';
  const today = new Date();
  const earns = (d: Date) => earnsSeventhDay(d, (x) => getShiftRun(x, group, config), (k) => !!leaves?.[k]);
  const cut = useMemo(() => applyCutoffSource(payroll, settings.cutoffSource, settings.cutoffDay || 15), [payroll, settings.cutoffSource, settings.cutoffDay]);
  const cur = useMemo(
    () => getPeriodFromCalendar(new Date(), cut.entries, cut.day),
    [cut],
  );
  const s = useMemo(
    () => summarize(new Date(), logs, settings, isWork, { from: cur.from, to: cur.to }, earns, leaves, dayHours),
    [logs, settings, group, config, cur.from, cur.to, leaves],
  );
  // الفترة المنتهية التي لم يُصرف راتبها: هي المهمة يوم كعب الراتب
  const pending = useMemo(() => getPendingPeriod(new Date(), cut.entries, cut.day), [cut]);
  const p = useMemo(
    () => (pending ? summarize(new Date(pending.to + 'T12:00:00'), logs, settings, isWork, { from: pending.from, to: pending.to }, earns, leaves, dayHours) : null),
    [pending, logs, settings, group, config, leaves],
  );
  const next = nextDates(today, cut.entries);
  /** وضع الشهر الكامل: نهاية الفترة آخر الشهر (كعوب الشركة)، والمواعيد المعلنة للإيداع والكعب فقط */
  const monthMode = cut.day === 0;
  const cutoffUp = monthMode || payroll.length === 0 ? nextOccurrence(today, cut.day) : next.cutoff;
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
  const nextPeriod = useMemo(() => getPeriodFromCalendar(addDays(parseISO(cur.to), 1), cut.entries, cut.day), [cur.to, cut]);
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
  const money = (x: number | null) => (x == null ? '—' : L("{0} ريال", m2(x)));
  const dueLabel = (u: { daysLeft: number } | null) => (u ? (u.daysLeft === 0 ? L("اليوم") : L("بعد {0} يوم", n(u.daysLeft))) : '—');
  const baseText = settings.deductionBase === 'basic' ? L("الأجر الخاضع للتأمينات") : settings.deductionBase === 'basic_allow' ? L("البيسك مع البدلات") : L("البيسك والبدلات والعمل الإضافي");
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

  /** تقدير التطبيق لفترة تنتهي في هذا التاريخ (لمقارنة كعب رسمي سابق) */
  const appStubFor = (periodEnding: string) => {
    if (!settings.hourlyRate) return null;
    const per = getPeriodFromCalendar(parseISO((cut.day ? cut.entries.find((e) => e.periodEnd.slice(0, 7) === periodEnding.slice(0, 7))?.periodEnd ?? periodEnding : periodEnding) + 'T12:00:00'), cut.entries, cut.day);
    const sum = summarize(parseISO(per.to + 'T12:00:00'), logs, settings, isWork, { from: per.from, to: per.to }, earns, leaves, dayHours);
    return buildCompanyStub(sum, estimatePay(sum, settings, rules), settings);
  };

  const [reportMsg, setReportMsg] = useState('');
  /** يجهّز نص البلاغ (الفترة + بنود التقدير + صافيك الفعلي إن أدخلتَه) ويشاركه أو ينسخه؛ لا يُرسل شيء تلقائياً */
  const reportDiff = async () => {
    const e0 = checkEst ?? est;
    const cs = buildCompanyStub(pending && p ? p : s, e0, settings);
    const actual = settings.stubChecks?.[checkKey];
    const lines = [
      L("بلاغ فرق — كعب الراتب (فترة تنتهي {0})", cs.periodEnding),
      ...cs.comp.map((l) => `+ ${l.label}: ${m2(l.amount)}`),
      ...cs.ded.map((l) => `- ${l.label}: ${m2(l.amount)}`),
      L("صافي التطبيق: {0}", m2(cs.net)),
      actual != null ? L("صافي كعبي الفعلي: {0}", m2(actual)) : L("صافي كعبي الفعلي: (لم أدخله)"),
      L("الفرق في بند: "),
    ].join('\n');
    try {
      if (navigator.share) { await navigator.share({ text: lines }); setReportMsg(L("تمت المشاركة.")); return; }
      await navigator.clipboard.writeText(lines);
      setReportMsg(L("نُسخ نص البلاغ؛ الصقه في رسالة لمن تتواصل معه."));
    } catch { setReportMsg(L("تعذّر النسخ أو المشاركة.")); }
  };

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
      const per = getPeriodFromCalendar(addDays(anchor, -1), cut.entries, cut.day);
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
      <h2 className="text-xl font-bold text-foreground">{L("كعب الراتب")}</h2>
      {!rawSettings.setupDone ? (
        <PayWizard settings={rawSettings} onUpdate={onUpdateSettings} onDone={() => { onUpdateSettings({ setupDone: true }); setTab('stub'); }} />
      ) : (<>
      <div className="grid grid-cols-5 gap-1 rounded-2xl bg-secondary/70 p-1" role="tablist">
        {([['stub', L("كعب الراتب")], ['rules', L("المدخلات")], ['leaves', L("الإجازات")], ['archive', L("الأرشيف")], ['help', L("التعليمات")]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-xl px-1 py-2 text-[11px] font-bold transition-all ${tab === id ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'stub' && (<>
        {stubToday && p && (
          <div role="status" className="rounded-2xl border-2 border-primary bg-primary/10 p-4">
            <div className="font-bold text-primary">{L("نزل كعب الراتب اليوم")}</div>
            <div className="mt-1 text-sm">
              {L("ما سجّلته للفترة المنتهية:")}{' '}{n(p.workDaysTotal)}{' '}{L("يوم دوام +")}{' '}{n(p.overtimeHours)}{' '}{L("ساعة عمل إضافي")}{p.overtimePay != null ? L(" (≈ {0} ريال)", n(p.overtimePay)) : ''}{L(". قارنها بكعب الراتب.")}
            </div>
          </div>
        )}

        {latestDoc && (
          <button type="button" data-testid="new-doc" onClick={() => setDocOf(latestDoc)}
            className="flex w-full items-center justify-between rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-start active:scale-[0.99]">
            <span>
              <span className="block text-sm font-bold text-primary">{L("صدر كشف فترتك المنتهية")}</span>
              <span className="block text-[11px] text-muted-foreground">{fmtDate(latestDoc.from)} – {fmtDate(latestDoc.to)}{' '}{L("· الصافي")}{' '}{money(latestDoc.net)}</span>
            </span>
            <span className="text-xs font-bold text-primary">{L("افتح")}</span>
          </button>
        )}

        {est.rate == null ? (
          <div className="rounded-2xl border border-dashed border-border p-5 text-sm" data-testid="need-basic">
            <div className="mb-1 font-bold">{L("لنبدأ بالمدخلات")}</div>
            {L("أدخل البيسك والدرجة في «المدخلات» (أو أعد الأسئلة منها) لتظهر لك بطاقة الراتب والبنود.")}
          </div>
        ) : (<>
          <HeroCard
            label={L("ما سينزل في حسابك حتى اليوم")}
            value={money(est.netSoFar)}
            projected={money(est.netProjected)}
            period={`${fmtDate(s.period.from)} – ${fmtDate(s.period.to)}`}
            progress={soFarFrac}
            progressLabel={L("اليوم {0} من {1} يوماً في الفترة · {2}", n(s.periodDaysSoFar), n(s.periodDays), cur.announced ? L("فترة الشركة") : L("فترة تقديرية"))}
            chips={[
              { label: monthMode ? L("نهاية الفترة") : L("قفل الراتب"), value: dueLabel(cutoffUp) },
              { label: L("كعب الراتب"), value: dueLabel(next.stub ?? personal.stub) },
              { label: L("الراتب"), value: dueLabel(next.salary ?? personal.salary) },
            ]}
          />

          <div className="grid grid-cols-3 gap-2.5">
            <QuickStat icon={CalendarCheck} label={L("أيام الدوام")} value={n(s.workDaysSoFar)} sub={L("من {0}", n(s.workDaysTotal))} />
            <QuickStat icon={Clock} label={L("عمل إضافي")} value={n(s.overtimeHours)} sub={L("ساعة · {0} يوم", n(s.overtimeDays))} tone="accent" />
            <QuickStat icon={Sparkles} label={L("اليوم السابع")} value={n(s.seventhDays)} sub={s.futureBonusWeighted > 0 ? L("متوقع بعدها {0}", n(upcomingSeventh)) : L("يوم")} tone="accent" />
          </div>

          <div data-testid="stub-style-toggle" className="flex gap-1 rounded-xl border border-border bg-card p-1 text-xs font-bold">
            {([['app', L("عرض التطبيق")], ['company', L("مطابق لكعب الشركة")]] as const).map(([id, label]) => (
              <button key={id} type="button" data-testid={`stub-style-${id}`} onClick={() => onUpdateSettings({ stubStyle: id })}
                className={`flex-1 rounded-lg px-3 py-2 ${(settings.stubStyle ?? 'app') === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{label}</button>
            ))}
          </div>

          {settings.stubStyle === 'company' && (
            <div className="space-y-2">
              <CompanyStubView cs={buildCompanyStub(s, est, settings)} vacationDays={settings.vacationBalance ?? null} />
              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2 text-xs">
                <span>{L("رصيد الإجازة (اختياري). لا يحسبه التطبيق؛ يؤخذ من كعبك ويظهر في النسخة المطابقة.")}</span>
                <input data-testid="vacation-balance" type="number" inputMode="numeric" min="0" className="w-20 rounded-lg border border-border bg-background px-2 py-1 text-center"
                  value={settings.vacationBalance ?? ''} onChange={(e) => onUpdateSettings({ vacationBalance: e.target.value === '' ? null : Number(e.target.value) })} />
              </label>
            </div>
          )}

          <details className="rounded-2xl">
            <summary className="cursor-pointer rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold">{L("مقارنة كعب رسمي بالتطبيق")}</summary>
            <div className="mt-2"><StubImportPanel settings={settings} onUpdateSettings={onUpdateSettings} appStubFor={appStubFor} /></div>
          </details>

          <div data-testid="stub-lines" className={`space-y-3 ${settings.stubStyle === 'company' ? 'hidden' : ''}`}>
            <Section tone="in" title={L("الدخل")} total={money(incSo)}>
              <ExplainRow tone="in" icon={Wallet} title={settings.basicSalary ? L("الراتب الأساسي (البيسك)") : L("ساعات الدوام العادية")}
                subtitle={settings.basicSalary ? L("ثابت كل فترة") : L("{0} ساعة", n(s.regularHoursSoFar))}
                value={money(baseSo)} soon={money(baseTot)}
                explain={settings.basicSalary
                  ? <>{L("البيسك الذي أدخلتَه (")}{money(settings.basicSalary)}{L(") يُصرف ثابتاً كل فترة مهما كان عدد أيام دوامك. «حتى اليوم» هو نصيب الأيام التي مضت:")}{' '}{n(s.periodDaysSoFar)}{' '}{L("من")}{' '}{n(s.periodDays)}{' '}{L("يوماً. لا يُخصم منه إلا الغياب أو الساعات الناقصة.")}</>
                  : <>{L("ساعات دوامك × سعر الساعة الذي أدخلتَه. أدخل البيسك ليصير الراتب ثابتاً كما في كعب الراتب.")}</>} />
              {s.byType.map((b) => (
                <ExplainRow key={b.id || 'base'} tone="in" icon={Clock} title={L("عمل إضافي {0}", b.name)} subtitle={L("{0} ساعة × {1}", n(b.hours), n(b.multiplier))}
                  value={money(Math.round(b.hours * b.multiplier * (est.rate ?? 0) * 100) / 100)}
                  explain={<>{L("الساعات التي سجّلتَها بنفسك (")}{n(b.hours)}{' '}{L("ساعة) × سعر ساعتك (")}{money(est.rate)}{L(") × المعامل (")}{n(b.multiplier)}{L("). المعامل: نظام ٨ ساعات ساعة ونصف، ونظام ١٢ ساعة بساعتها (وفي رمضان ساعة ونصف)، والعطلة الرسمية ساعتان، ويوم الراحة ساعة ونصف.")}</>} />
              ))}
              {(s.seventhHours > 0 || s.futureBonusWeighted > 0) && (
                <ExplainRow tone="in" icon={Sparkles} title={L("اليوم السابع")} subtitle={L("{0} ساعة", n(s.seventhHours))}
                  value={money(est.seventhPaySoFar)} soon={money(est.seventhPayTotal)}
                  explain={<>{L("مكافأة تُضاف تلقائياً حين تكمل سبعة أيام دوام متتالية بلا إجازة أو غياب. تُحسب بعدد ساعات يومك (")}{n(settings.hoursSystem)}{L(") × سعر ساعتك × معامل اليوم. بند مستقل عن العمل الإضافي الذي سجّلتَه.")}</>} />
              )}
              {(est.allowanceFull.total > 0 || est.allowanceFull.housingCompany > 0) && ([
                [L("بدل الشيفت"), est.allowanceFull.shift, Briefcase, <>{L("بدل شهري يعتمد على درجتك. يُحسب لك بقدر أيام الفترة التي لم تكن فيها في إجازة، ثم يُوزَّع حسب الطريقة التي اخترتها في «المدخلات».")}</>],
                [L("بدل المواصلات"), est.allowanceFull.transport, Car, <>{L("نسبة من البيسك. يُحسب بتناسب أيام الفترة، ويمكنك إطفاؤه من «بدلاتي» إن كان عندك سيارة من الشركة.")}</>],
                [L("بدل السكن"), est.allowanceFull.housing, Home, <>{L("نسبة من البيسك مع حد أدنى سنوي، ويُحسب لك لأنك لست ساكناً في سكن الشركة. يُوزَّع يومياً بتناسب أيام الفترة.")}</>],
                [L("بدل السكن"), est.allowanceFull.housingCompany, Home, <>{L("بدل سكن كامل يُحسب لك على الورق ثم يُخصم بالمثل لأنك ساكن في سكن الشركة، فلا يغيّر صافيك. نظهره لتعرف كل ما أُضيف وكل ما خُصم.")}</>],
                [L("بدل الخطر"), est.allowanceFull.hazard, ShieldAlert, <>{L("نسبة من البيسك لموظفي الأمن، وتظهر لأنك فعّلتَ «أعمل في الأمن».")}</>],
              ] as [string, number, LucideIcon, ReactNode][]).filter(([, v]) => v > 0).map(([label, v, Icon, why]) => (
                <ExplainRow key={label} tone="in" icon={Icon} title={label} subtitle={L("بتناسب {0} من {1} يوماً", n(s.periodDays - s.leaveDaysTotal), n(s.periodDays))}
                  value={money(Math.round(v * est.allowFracSo * 100) / 100)}
                  soon={money(Math.round(v * est.allowFracTot * 100) / 100)} explain={why} />
              ))}
              {est.allowances > 0 && (
                <ExplainRow tone="in" icon={ReceiptText} title={L("بدلات أخرى")} subtitle={L("من إدخالك")} value={money(est.allowances)} explain={<>{L("مبلغ ثابت أدخلتَه أنت في «المدخلات».")}</>} />
              )}
            </Section>

            <Section tone="out" title={L("الخصومات")} total={`− ${money(dedSo)}`}>
              {est.absenceDeductionSoFar > 0 && (
                <ExplainRow tone="out" icon={UserX} title={L("خصم غياب")} subtitle={L("{0} يوم", n(s.deductedDaysSoFar))} value={`− ${money(est.absenceDeductionSoFar)}`}
                  explain={<>{L("كل يوم غياب مخصوم (رمز X أو Z) ينقص أجر يوم دوام كامل = ساعات اليوم (")}{n(settings.hoursSystem)}{L(") × سعر ساعتك. أما الإجازات المدفوعة (L وP وM) فلا تُخصم.")}</>} />
              )}
              {s.shortHours > 0 && (
                <ExplainRow tone="out" icon={MinusCircle} title={L("ساعات ناقصة")} subtitle={L("{0} ساعة", n(s.shortHours))} value={`− ${money(est.shortDeduction)}`}
                  explain={<>{L("الساعات التي سجّلتَها «ساعات ناقصة» (")}{n(s.shortHours)}{L(") × سعر ساعتك، وتُخصم من البيسك.")}</>} />
              )}
              {est.sanedTotal > 0 && (
                <ExplainRow tone="out" icon={ShieldCheck} title={L("ساند")} subtitle={L("خصم نظامي")} value={`− ${money(est.sanedSoFar)}`} soon={`− ${money(est.sanedTotal)}`}
                  explain={<>{L("نسبة نظامية تُحسب من")}{' '}{baseText}{L(". يمكنك تعديل النسبة من «نسبي الخاصة» في المدخلات إن اختلفت عندك.")}</>} />
              )}
              {est.gosiTotal > 0 && (
                <ExplainRow tone="out" icon={Landmark} title={L("التأمينات")} subtitle={L("خصم نظامي")} value={`− ${money(est.gosiSoFar)}`} soon={`− ${money(est.gosiTotal)}`}
                  explain={<>{L("نسبة نظامية تُحسب من")}{' '}{baseText}{L(". يمكنك تعديل النسبة من «نسبي الخاصة» في المدخلات إن اختلفت عندك.")}</>} />
              )}
              {est.allowanceFull.housingCompany > 0 && (
                <ExplainRow tone="out" icon={Home} title={L("سكن الشركة")} subtitle={L("مقابل بدل السكن")} value={`− ${money(Math.round(est.allowanceFull.housingCompany * est.allowFracSo * 100) / 100)}`}
                  soon={`− ${money(Math.round(est.allowanceFull.housingCompany * est.allowFracTot * 100) / 100)}`}
                  explain={<>{L("لأنك ساكن في سكن الشركة يُخصم بدل السكن المضاف بالمثل، فصافي أثره عليك صفر.")}</>} />
              )}
              {est.homeLoan > 0 && (
                <ExplainRow tone="out" icon={Home} title={L("قرض الإسكان")} subtitle={L("قسط شهري")} value={`− ${money(loanSo)}`} soon={`− ${money(est.homeLoan)}`}
                  explain={<>{L("نسبة من البيسك تُخصم شهرياً لأنك فعّلتَ «قرض الإسكان». «حتى اليوم» هو نصيب الأيام الماضية من الفترة.")}</>} />
              )}
              {est.savings > 0 && (
                <ExplainRow tone="out" icon={PiggyBank} title={L("ادخار")} subtitle={L("من إدخالك")} value={`− ${money(savSo)}`} soon={`− ${money(est.savings)}`}
                  explain={<>{L("المبلغ الشهري الذي أدخلتَه أنت. حتى اليوم هو نصيب الأيام الماضية.")}</>} />
              )}
              {est.deductions > 0 && (
                <ExplainRow tone="out" icon={ReceiptText} title={L("خصومات أخرى")} subtitle={L("من إدخالك")} value={`− ${money(est.deductions)}`} explain={<>{L("مبلغ ثابت أدخلتَه أنت في «المدخلات».")}</>} />
              )}
              {dedSo === 0 && est.sanedTotal === 0 && est.gosiTotal === 0 && <div className="px-4 py-3 text-xs text-muted-foreground">{L("لا خصومات مفعّلة. اختر خصوماتك من «المدخلات».")}</div>}
            </Section>

            <div className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3" data-testid="gross-row">
              <span className="font-bold">{L("إجمالي الراتب قبل الخصومات")}</span>
              <span className="text-end">
                <span className="block text-base font-extrabold">{money(incSo)}</span>
                <span className="block text-[10px] text-muted-foreground">{L("المتوقع")}{' '}{money(incTot)}</span>
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-primary/10 px-4 py-3" data-testid="net-row">
              <span className="font-bold">{L("الصافي: ما سينزل في حسابك")}</span>
              <span className="text-end">
                <span className="block text-lg font-extrabold text-primary">{money(est.netSoFar)}</span>
                <span className="block text-[10px] text-muted-foreground" data-testid="line-soon">{L("المتوقع")}{' '}{money(est.netProjected)}</span>
              </span>
            </div>
          </div>

          <InfoCard title={L("كيف يُحسب سعر ساعتك؟")} testid="rate-card">
            <p className="text-[12px] leading-relaxed text-foreground/85">
              {L("سعر الساعة = البيسك السنوي ÷ ساعات السنة. سعر ساعتك الآن")}{' '}<b>{money(est.rate)}</b>{L(". يُستعمل في العمل الإضافي واليوم السابع وخصم الغياب والساعات الناقصة.")}
              {rawSettings.hourlyRate ? L(" (أنت أدخلتَ السعر يدوياً.)") : L(" وتستطيع تثبيته بيدك من «المدخلات».")}
            </p>
          </InfoCard>
        </>)}

        {(payroll.length > 0 || personal.stub || personal.salary) && (
          <InfoCard title={payroll.length > 0 ? L("مواعيد الشركة") : L("مواعيدك (من إدخالك)")} testid="company-dates">
            <div className="space-y-1">
              {payroll.length > 0 ? (<>
                <DateRow label={monthMode ? L("نهاية الفترة") : L("قفل الراتب")} u={cutoffUp} />
                <DateRow label={L("كعب الراتب")} u={next.stub ?? personal.stub} />
                <DateRow label={L("الراتب")} u={next.salary ?? personal.salary} />
                {(cut.entries.find((e) => (monthMode ? (e.salaryDate ?? '').slice(0, 7) === cur.to.slice(0, 7) : e.periodEnd === cur.to)))?.note && (
                  <div className="pt-1 text-[11px] text-muted-foreground" data-testid="payroll-note">{cut.entries.find((e) => (monthMode ? (e.salaryDate ?? '').slice(0, 7) === cur.to.slice(0, 7) : e.periodEnd === cur.to))!.note}</div>
                )}
              </>) : (<>
                <DateRow label={monthMode ? L("نهاية الفترة") : L("قفل الراتب")} u={nextOccurrence(today, cut.day)} />
                <DateRow label={L("كعب الراتب")} u={personal.stub} />
                <DateRow label={L("الراتب")} u={personal.salary} />
              </>)}
            </div>
          </InfoCard>
        )}

        {nextEst && (
          <InfoCard title={L("الفترة القادمة ({0} – {1}) — متوقع", fmtDate(nextPeriod.from), fmtDate(nextPeriod.to))} testid="next-forecast">
            <div className="space-y-1">
              <Line label={L("أيام دوام")} value={n(nextSum.workDaysTotal)} />
              <Line label={L("يوم سابع متوقع")} value={L("{0} يوم", n(nextSeventh))} />
              <Line label={L("إجمالي متوقع")} value={money(nextEst.grossProjected)} />
              <Line bold label={L("صافي متوقع")} value={money(nextEst.netProjected)} />
            </div>
          </InfoCard>
        )}

        {rows.length > 0 && (
          <Collapsible title={L("راتبك يوماً بيوم")} testid="daily">
            <div className="max-h-72 space-y-1 overflow-auto">
              {[...rows].reverse().map((r) => (
                <div key={r.date} className="flex items-center justify-between border-b border-border/50 py-1 text-sm">
                  <div>
                    <span className="font-semibold">{format(parseISO(r.date), 'EEE d', { locale: dfLocale })}</span>
                    <span className="ms-2 text-xs text-muted-foreground">{r.leave ? `${r.leave} Time` + (r.straightHours === 0 && r.worked ? L(" (مخصوم)") : '') : r.worked ? L("دوام {0}س", n(r.straightHours)) : L("راحة")}</span>
                    {r.bonusHours > 0 && <span className="ms-2 text-xs text-primary">+{n(r.bonusHours)}{L("س اليوم السابع")}</span>}
                    {r.overtimeHours > 0 && (
                      <span className="ms-2 text-xs text-primary">+{n(r.overtimeHours)}{L("س عمل إضافي")}{r.overtimeLabel && r.overtimeLabel !== L("عادي") ? ` (${r.overtimeLabel})` : ''} · ×{n(r.overtimeMult)}</span>
                    )}
                    {r.shortHours > 0 && <span className="ms-2 text-xs font-bold text-destructive">−{n(r.shortHours)}</span>}
                  </div>
                  <div className="text-end">
                    <div className="font-semibold">{money(r.amount)}</div>
                    {r.cumulative != null && <div className="text-[11px] text-muted-foreground">{L("المجموع")}{' '}{n(r.cumulative)}</div>}
                  </div>
                </div>
              ))}
            </div>
          </Collapsible>
        )}

        {p && pending && (
          <InfoCard title={L("الفترة المنتهية ({0} – {1}) — لم يُصرف راتبها", fmtDate(pending.from), fmtDate(pending.to))} testid="pending-period">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Mini label={L("أيام")} value={n(p.workDaysTotal)} />
              <Mini label={L("ساعات")} value={n(p.regularHoursTotal)} />
              <Mini label={L("عمل إضافي")} value={n(p.overtimeHours)} />
            </div>
            {estP && estP.rate != null && (
              <div className="mt-2 space-y-0.5 text-sm">
                <div>{L("الأساسي:")}{' '}<b>{money(estP.straightPayTotal)}</b>{' '}{L("· عمل إضافي:")}{' '}<b>{money(estP.overtimePay)}</b></div>
                <div>{L("المتوقع (صافي):")}{' '}<b>{money(estP.netProjected)}</b></div>
              </div>
            )}
          </InfoCard>
        )}

        {checkEst && checkEst.netProjected != null && (
          <InfoCard title={L("قارن بكعب الراتب الرسمي")} testid="stub-check">
            <label className="text-xs text-muted-foreground">{L("صافي كعب الراتب الفعلي (ريال)")}</label>
            {numField(actual ?? null, (x) => {
              const next = { ...settings.stubChecks };
              if (x == null) delete next[checkKey]; else next[checkKey] = x;
              onUpdateSettings({ stubChecks: next });
            }, { min: '0', step: '0.01' })}
            {actual != null && (() => {
              const diff = Math.round((actual - checkEst.netProjected!) * 100) / 100;
              return (
                <div className={`mt-2 text-sm font-semibold ${diff === 0 ? 'text-primary' : 'text-destructive'}`}>
                  {diff === 0 ? L("مطابق لتقديرك") : diff > 0 ? L("الفعلي أعلى من تقديرك بـ {0} ريال", m2(diff)) : L("الفعلي أقل من تقديرك بـ {0} ريال — قارن البنود بكعبك وراجع المبرمج", m2(-diff))}
                </div>
              );
            })()}
          </InfoCard>
        )}

        <Collapsible title={L("لماذا قد يختلف عن كعبي الرسمي؟")} testid="why-differ">
          <ul className="list-disc space-y-1.5 ps-5">
            <li>{L("التطبيق يحسب مما سجّلتَه أنت فقط؛ ما لم تسجّله لا يظهر.")}</li>
            <li>{L("التسويات والفروقات الرجعية (Retro) التي تضيفها الشركة لا يعرفها التطبيق.")}</li>
            <li>{L("النسب وتوزيع البدلات مأخوذة من كعوب الراتب، وقد تختلف حالتك الخاصة.")}</li>
            <li>{L("التقريب بالريال قد يعطي فرقاً صغيراً.")}</li>
            <li>{L("كعب الراتب الرسمي هو المرجع النهائي دائماً. وإن وجدت فرقاً فاضغط «أبلغ عن فرق».")}</li>
          </ul>
        </Collapsible>

        <button type="button" data-testid="report-diff" onClick={reportDiff}
          className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm font-bold text-primary">
          {L("أبلغ عن فرق عن كعب الراتب")}
        </button>
        {reportMsg && <div data-testid="report-msg" className="text-center text-[11px] text-muted-foreground">{reportMsg}</div>}
      </>)}

      {tab === 'leaves' && (
        <div className="space-y-3" data-testid="leaves-tab">
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="text-sm font-semibold">{L("إضافة إجازة أو غياب من تاريخ إلى تاريخ")}</div>
            <p className="text-xs text-muted-foreground">{L("تُسجَّل لكل يوم في التقويم، وتُخصم نسبتها من البدلات. يمكنك إضافة عدة فترات خلال السنة.")}</p>
            <select aria-label={L("نوع الإجازة")} className="w-full rounded-lg border border-border bg-background p-2 text-sm"
              value={leaveForm.code} onChange={(e) => setLeaveForm({ ...leaveForm, code: e.target.value as LeaveCode })}>
              {LEAVE_TYPES.map((l) => <option key={l.code} value={l.code}>{l.code} Time — {l.label}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-xs">{isEN ? 'From' : 'من'}</label><Input type="date" aria-label={L("من تاريخ")} value={leaveForm.from} onChange={(e) => setLeaveForm({ ...leaveForm, from: e.target.value, to: leaveForm.to || e.target.value })} /></div>
              <div><label className="text-xs">{L("إلى")}</label><Input type="date" aria-label={L("إلى تاريخ")} value={leaveForm.to} min={leaveForm.from} onChange={(e) => setLeaveForm({ ...leaveForm, to: e.target.value })} /></div>
            </div>
            <button data-testid="leave-add" disabled={!leaveForm.from || !leaveForm.to || leaveForm.to < leaveForm.from || !onSetLeaveRange}
              onClick={() => { onSetLeaveRange!(leaveForm.from, leaveForm.to, leaveForm.code); setLeaveForm({ ...leaveForm, from: '', to: '' }); }}
              className="w-full rounded-lg bg-primary py-2 text-sm text-primary-foreground disabled:opacity-50">{L("حفظ الإجازة")}</button>
          </div>
          <div className="rounded-xl border border-border bg-card p-3 space-y-1.5">
            <div className="text-xs text-muted-foreground">{L("إجازاتك المسجّلة (")}{n(leaveDaysTotalYear)}{' '}{L("يوم)")}</div>
            {leaveRanges.length === 0 && <div className="text-sm text-muted-foreground">{L("لا شيء مسجّل.")}</div>}
            {leaveRanges.map((r) => (
              <div key={r.from + r.code} className="flex items-center justify-between text-sm rounded-lg bg-secondary/50 px-3 py-1.5">
                <span>{r.code} Time · {fmtDate(r.from)}{r.to !== r.from ? ` – ${fmtDate(r.to)}` : ''} ({n(r.days)}{' '}{L("يوم)")}</span>
                <button aria-label={L("حذف الإجازة")} onClick={() => onSetLeaveRange?.(r.from, r.to, null)}><Trash2 className="w-4 h-4 text-destructive" /></button>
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
              <div className="mb-2 text-sm font-bold">{L("مدة الاحتفاظ بالكشوف")}</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[3, 6, 12, 24].map((m) => (
                  <button key={m} onClick={() => onUpdateSettings({ archiveMonths: m })} aria-pressed={(rawSettings.archiveMonths ?? 12) === m}
                    className={`rounded-xl border py-2 text-xs font-bold ${(rawSettings.archiveMonths ?? 12) === m ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
                    {n(m)}{' '}{L("شهراً")}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">{L("الأقدم يُحذف تلقائياً من جوالك ليبقى التطبيق خفيفاً.")}</p>
            </div>
            <p className="text-xs text-muted-foreground">{L("يصدر كشف كل فترة تلقائياً بعد قفل الراتب ويُحفظ على جوالك كما صدر، ولا يتغير بتعديل إعداداتك. اضغط أي فترة لتفتح كشفها.")}</p>
            {list.length === 0 && <div className="rounded-xl border border-dashed border-border p-4 text-sm">{L("لا فترات منتهية محفوظة بعد. تظهر هنا بعد انتهاء أول فترة (يلزم سعر الساعة أو البيسك).")}</div>}
            {years.map((y) => {
              const ys = list.filter((x) => x.to.startsWith(y));
              const total = ys.reduce((a, x) => a + (x.net ?? 0), 0);
              const ot = ys.reduce((a, x) => a + x.overtimeHours, 0);
              return (
                <div key={y} className="rounded-xl border border-border bg-card p-3 space-y-2">
                  <div className="flex justify-between font-bold"><span>{y}</span><span className="text-primary">{money(total)}</span></div>
                  <div className="text-[11px] text-muted-foreground">{n(ys.length)}{' '}{L("فترة ·")}{' '}{n(ot)}{' '}{L("ساعة عمل إضافي فعلية")}</div>
                  {ys.map((x) => (
                    <button key={x.to} type="button" data-testid="archive-item" onClick={() => setDocOf(x)} className="flex w-full items-center justify-between border-t border-border/50 pt-1.5 text-start text-sm active:bg-secondary/40">
                      <div>
                        <div className="font-semibold">{fmtDate(x.from)} – {fmtDate(x.to)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {n(x.days)}{' '}{L("يوم · عمل إضافي")}{' '}{n(x.overtimeHours)}{L("س")}{x.seventhHours > 0 ? L(" · سابع {0}س", n(x.seventhHours)) : ''}{' '}{L("· بدلات")}{' '}{n(x.allowances)}{' '}{L("· خصومات")}{' '}{n(x.deductions)}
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
            <div className="text-xs text-muted-foreground">{L("المعاملات (نظام")}{' '}{n(settings.hoursSystem)}{' '}{L("ساعة)")}</div>
            <Line label={L("ساعة الدوام العادية")} value={`×${n(1)}`} />
            <Line label={L("عمل إضافي عادي")} value={`×${n(baseMultiplier(settings.hoursSystem))}`} />
            <Line label={L("عمل إضافي في يوم الراحة")} value={`×${n(OFF_DAY_MULTIPLIER)}`} />
            {settings.hoursSystem === 12 && <Line label={L("عمل إضافي في رمضان")} value={`×${n(RAMADAN_MULTIPLIER)}`} />}
            {settings.dayTypes.map((d) => <Line key={d.id} label={d.name} value={`×${n(d.multiplier)}`} />)}
            <Line label={L("ساعة ناقصة")} value="−١" red />
          </div>
          <HelpList title={L("العمل الإضافي والناقص")} items={[
            L("اضغط اليوم ثم «اشتغلت عملاً إضافياً» ثم «حفظ»."),
            L("٨ ساعات: الساعة بساعة ونصف. ١٢ ساعة: الساعة بساعتها."),
            L("العطلة الرسمية ×٢ وتغلب غيرها."),
            L("الشغل في يوم الراحة ×١٫٥."),
            L("«ساعات ناقصة»: تُخصم الساعة من البيسك بسعرها."),
          ]} />
          <HelpList title={L("اليوم السابع")} items={[
            L("بند مستقل عن العمل الإضافي."),
            L("يُضاف تلقائياً عند إكمال ٧ أيام دوام متتالية."),
            L("أي إجازة أو غياب في الأيام السبعة يلغيه."),
          ]} />
          <HelpList title={L("رموز الإجازة")} items={LEAVE_TYPES.map((l) => `${l.code} Time: ${l.label}`)} />
          <HelpList title={L("البدلات والخصومات")} items={[
            L("بدل الشيفت يعتمد على درجتك."),
            L("بدل المواصلات والسكن وبدل الخطر تُحسب من البيسك."),
            L("من يسكن في سكن الشركة لا يُحسب له بدل السكن."),
            L("من عنده سيارة من الشركة يطفئ بدل المواصلات."),
            L("ساند والتأمينات يُخصمان من الأجر الخاضع للتأمينات."),
            L("سعر الساعة يُحسب من البيسك."),
            L("اختر في «المدخلات» ما ينطبق عليك فقط."),
          ]} />
          <HelpList title={L("تنبيه")} items={[
            L("الأرقام تقديرية؛ وإن وجدت فرقاً عن كعبك فاضغط «أبلغ عن فرق»."),
            L("كعب الراتب الرسمي من الشركة هو المرجع."),
            L("كل مدخلاتك تبقى على جوالك."),
          ]} />
        </div>
      )}

      {tab === 'rules' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-muted-foreground">{L("مدخلاتك تبقى على جهازك.")}</div>
              <button onClick={() => onUpdateSettings({ setupDone: false })} className="text-xs text-primary font-semibold" data-testid="rerun-wizard">{L("أعد الأسئلة")}</button>
            </div>
            <div>
              <div className="text-sm font-semibold mb-2">{L("نظام الدوام")}</div>
              <div className="flex gap-2">
                {([8, 12] as HoursSystem[]).map((h) => (
                  <button key={h} disabled={h === 12 && !HOURS_12_AVAILABLE} onClick={() => onUpdateSettings({ hoursSystem: h })}
                    className={`flex-1 rounded-lg border p-2 text-sm disabled:opacity-50 ${settings.hoursSystem === h ? 'bg-primary text-primary-foreground border-primary' : 'border-border'}`}>
                    {n(h)}{' '}{L("ساعة")}{' '}{h === 12 ? (HOURS_12_AVAILABLE ? L("(العمل الإضافي بساعته)") : L("(غير متاح مؤقتاً)")) : L("(ساعة ونصف)")}
                  </button>
                ))}
              </div>
              {!HOURS_12_AVAILABLE && <p data-testid="hours12-off" className="text-[11px] text-muted-foreground mt-1">{L("نظام ١٢ ساعة غير متاح مؤقتاً حتى نعتمد حساباته من جدول الشركة، والحساب الآن على نظام ٨ ساعات.")}</p>}
            </div>
            <div className="space-y-3 rounded-lg border border-border/60 p-3" data-testid="allowance-inputs">
              <div className="text-sm font-semibold">{L("الراتب الأساسي والبدلات")}</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold">{L("الراتب الأساسي (ريال/شهر)")}</label>
                  {numField(rawSettings.basicSalary, (x) => onUpdateSettings({ basicSalary: x }), { min: '0', step: '1' })}
                </div>
                <div>
                  <label className="text-xs font-semibold">{L("الدرجة الوظيفية")}</label>
                  {numField(rawSettings.grade, (x) => onUpdateSettings({ grade: x == null ? null : Math.round(x) }), { min: '0', max: '30', step: '1' })}
                </div>
              </div>
              <label className="flex items-center justify-between text-sm">
                {L("ساكن في سكن الشركة (يُلغى بدل السكن)")}
                <input type="checkbox" checked={rawSettings.livesInHousing} onChange={(e) => onUpdateSettings({ livesInHousing: e.target.checked })} />
              </label>
              <label className="flex items-center justify-between text-sm">
                {L("أعمل في الأمن")}
                <input data-testid="security-toggle" type="checkbox" checked={rawSettings.security} onChange={(e) => onUpdateSettings({ security: e.target.checked })} />
              </label>
              <div>
                <label className="text-xs font-semibold">{L("ادخار شهري (ريال، إن وجد)")}</label>
                {numField(rawSettings.savings, (x) => onUpdateSettings({ savings: x }), { min: '0', step: '1' })}
              </div>
              <div data-testid="allow-choices" className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="text-sm font-semibold">{L("بدلاتي (فعّل ما تستلمه)")}</div>
                <Toggle label={L("بدل الشيفت")} checked={rawSettings.allowShift} onChange={(v) => onUpdateSettings({ allowShift: v })} testid="allow-shift" />
                <Toggle label={L("بدل المواصلات (أطفئه إن عندك سيارة من الشركة)")} checked={rawSettings.allowTransport} onChange={(v) => onUpdateSettings({ allowTransport: v })} testid="allow-transport" />
                {!rawSettings.livesInHousing && (
                  <Toggle label={L("بدل السكن")} checked={rawSettings.allowHousing} onChange={(v) => onUpdateSettings({ allowHousing: v })} testid="allow-housing" />
                )}
                <Toggle label={L("بدل الخطر (للأمن)")} checked={rawSettings.security} onChange={(v) => onUpdateSettings({ security: v })} testid="allow-hazard" />
              </div>
              <div data-testid="deduct-choices" className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="text-sm font-semibold">{L("خصوماتي (فعّل ما يُخصم منك)")}</div>
                <Toggle label={L("ساند")} checked={rawSettings.deductSaned} onChange={(v) => onUpdateSettings({ deductSaned: v })} testid="deduct-saned" />
                <Toggle label={L("التأمينات")} checked={rawSettings.deductGosi} onChange={(v) => onUpdateSettings({ deductGosi: v })} testid="deduct-gosi" />
                <Toggle label={L("قرض الإسكان")} checked={rawSettings.homeLoan} onChange={(v) => onUpdateSettings({ homeLoan: v })} testid="deduct-loan" />
                {rawSettings.homeLoan && (() => {
                  const bal = rawSettings.homeLoanBalance;
                  const usual = rawSettings.basicSalary ? Math.round(rawSettings.basicSalary * rulesProp.homeLoanPct) / 100 : 0;
                  const po = loanPayoff(usual, bal);
                  return (
                    <div data-testid="loan-balance" className="rounded-lg bg-muted/40 p-2 space-y-2">
                      <div className="text-[11px] text-muted-foreground">{L("لإيقاف الخصم عند السداد: أدخل «HOP Balance» وتاريخه (as of) من آخر كعب لك.")}</div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder={L("الرصيد")} data-testid="loan-amount"
                          value={bal?.amount ?? ''} onChange={(e) => onUpdateSettings({ homeLoanBalance: e.target.value === '' ? null : { amount: Number(e.target.value), asOf: bal?.asOf ?? '' } })} />
                        <Input type="date" data-testid="loan-asof" value={bal?.asOf ?? ''}
                          onChange={(e) => onUpdateSettings({ homeLoanBalance: bal ? { ...bal, asOf: e.target.value } : { amount: 0, asOf: e.target.value } })} />
                      </div>
                      {po && <div data-testid="loan-payoff" className="text-[11px]">{L("آخر خصم متوقع:")}{' '}<b>{po.lastMonth}</b> ({po.count}{' '}{L("أقساط، الأخير")}{' '}{po.lastAmount}{' '}{L("ريال)")}</div>}
                    </div>
                  );
                })()}
              </div>
              <AnnualPaymentsEditor
                items={rawSettings.annualPayments ?? []}
                basic={rawSettings.basicSalary}
                onChange={(list) => onUpdateSettings({ annualPayments: list })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold">{L("قفل الراتب")}</label>
                <select data-testid="cutoff-source" className="w-full h-10 rounded-md border border-input bg-background text-xs"
                  value={settings.cutoffSource}
                  onChange={(e) => {
                    const v = e.target.value as typeof settings.cutoffSource;
                    onUpdateSettings({ cutoffSource: v, cutoffDay: v === 'day' ? settings.cutoffDay || 15 : 0 });
                  }}>
                  <option value="first">{L("التاريخ الأول (من نوفمبر 2026)")}</option>
                  <option value="regular">{L("القديم (نحو 21)")}</option>
                  <option value="month">{L("آخر الشهر")}</option>
                  <option value="day">{L("يوم أحدده")}</option>
                </select>
                {settings.cutoffSource === 'day' && (
                  <Input type="number" min="1" max="28" value={settings.cutoffDay || 15}
                    onChange={(e) => onUpdateSettings({ cutoffDay: parseInt(e.target.value) || 15 })} />
                )}
              </div>
              <div>
                <label className="text-xs font-semibold">{L("يوم كعب الراتب")}</label>
                {numField(settings.stubDay, (x) => onUpdateSettings({ stubDay: x == null ? null : Math.min(28, Math.max(1, Math.round(x))) }), { min: '1', max: '28', disabled: announced })}
              </div>
              <div>
                <label className="text-xs font-semibold">{L("يوم الراتب")}</label>
                {numField(settings.salaryDay, (x) => onUpdateSettings({ salaryDay: x == null ? null : Math.min(28, Math.max(1, Math.round(x))) }), { min: '1', max: '28', disabled: announced })}
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {announced ? L("مواعيد الشركة معلنة، فهي المعتمدة وهذه الخانات مقفلة.") : L("أدخل مواعيدك بنفسك وتتحمل مسؤوليتها، وتظهر في تطبيقك أنت فقط. وإن أُعلنت مواعيد الشركة فهي المعتمدة.")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold">{L("بدلات ثابتة للفترة (ريال)")}</label>
                {numField(settings.allowances, (x) => onUpdateSettings({ allowances: x }), { min: '0', step: '0.01' })}
              </div>
              <div>
                <label className="text-xs font-semibold">{L("خصومات أخرى ثابتة")}</label>
                {numField(settings.deductions, (x) => onUpdateSettings({ deductions: x }), { min: '0', step: '0.01' })}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-1">{L("أيام العطل (عيد، يوم وطني، تأسيس، إجازة طويلة)")}</div>
              <p className="text-xs text-muted-foreground mb-2">{L("العمل الإضافي في هذه التواريخ يُحسب بمعامل العطلة تلقائياً.")}</p>
              <div className="space-y-1.5">
                {[...settings.holidays].sort((x, y) => x.date.localeCompare(y.date)).map((h) => (
                  <div key={h.date} className="flex items-center justify-between text-sm rounded-lg bg-secondary/50 px-3 py-1.5">
                    <span>{h.name} — {fmtDate(h.date)}</span>
                    <button aria-label={L("حذف العطلة")} onClick={() => onUpdateSettings({ holidays: settings.holidays.filter((x) => x.date !== h.date) })}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center gap-2">
                  <Input type="date" aria-label={L("تاريخ العطلة")} value={newHol.date} onChange={(e) => setNewHol({ ...newHol, date: e.target.value })} />
                  <Input placeholder={L("الاسم")} aria-label={L("اسم العطلة")} value={newHol.name} onChange={(e) => setNewHol({ ...newHol, name: e.target.value })} />
                  <button
                    aria-label={L("إضافة عطلة")}
                    disabled={!newHol.date}
                    onClick={() => {
                      onUpdateSettings({
                        holidays: [...settings.holidays.filter((x) => x.date !== newHol.date), { date: newHol.date, name: newHol.name.trim() || L("عطلة") }],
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
              <div className="text-sm font-semibold mb-1">{L("أنواع الأيام الخاصة ومعاملاتها")}</div>
              <p className="text-xs text-muted-foreground mb-2">{L("تظهر في قائمة «نوع اليوم» عند تسجيل العمل الإضافي.")}</p>
              <div className="space-y-2">
                {settings.dayTypes.map((d) => (
                  <div key={d.id} className="flex items-center gap-2">
                    <Input value={d.name} onChange={(e) => updateType(d.id, { name: e.target.value })} />
                    <Input className="w-20" type="number" min="1" step="0.25" value={d.multiplier}
                      onChange={(e) => updateType(d.id, { multiplier: parseFloat(e.target.value) || 1 })} />
                    <button aria-label={L("حذف النوع")} onClick={() => onUpdateSettings({ dayTypes: settings.dayTypes.filter((x) => x.id !== d.id) })}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => onUpdateSettings({ dayTypes: [...settings.dayTypes, { id: `t${Date.now()}`, name: L("نوع جديد"), multiplier: 2 }] })}
                  className="flex items-center gap-1 text-sm text-primary font-semibold"
                >
                  <Plus className="w-4 h-4" />{' '}{L("إضافة نوع")}
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {L("هذه القواعد دليل إرشادي لمساعدتك على المراجعة، والمدخلات من مسؤوليتك. قواعد شركتك الرسمية هي المرجع.")}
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
      <ul className="list-disc ps-5 space-y-1 text-[13px] leading-relaxed">
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </div>
  );
}

function Line({ label, value, bold, soon, red }: { label: string; value: string; bold?: boolean; soon?: string; red?: boolean }) {
  return (
    <div className={`flex justify-between items-start text-sm ${bold ? 'font-bold' : ''}`}>
      <span>{label}</span>
      <span className="text-end">
        <span className={bold ? 'text-primary' : red ? 'font-bold text-destructive' : 'font-semibold'}>{value}</span>
        {soon && soon !== value && <span className="block text-[10px] font-normal text-muted-foreground" data-testid="line-soon">{L("المتوقع")}{' '}{soon}</span>}
      </span>
    </div>
  );
}

function DateRow({ label, u }: { label: string; u: { date: string; daysLeft: number } | null }) {
  return (
    <div className="flex justify-between text-sm">
      <span>{label}</span>
      <span className="font-semibold">
        {u ? `${fmtDate(u.date)} — ${u.daysLeft === 0 ? L("اليوم") : L("بعد {0} يوم", n(u.daysLeft))}` : '—'}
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
