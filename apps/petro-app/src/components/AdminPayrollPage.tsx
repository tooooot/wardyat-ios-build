import { L, dfLocale } from '@/i18n/L';
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { PayrollEntry } from '@/utils/payrollCalendar';

interface Props {
  entries: PayrollEntry[];
  error: string | null;
  onSave: (e: PayrollEntry) => Promise<boolean>;
  onRemove: (periodEnd: string) => Promise<boolean>;
}

const fmt = (k: string | null) => (k ? format(parseISO(k), 'EEEE d MMMM', { locale: dfLocale }) : '—');

/** شاشة المدير: يعلن مواعيد قفل الراتب وكعب الراتب والراتب لكل شهر */
export function AdminPayrollPage({ entries, error, onSave, onRemove }: Props) {
  const [periodEnd, setPeriodEnd] = useState('');
  const [first, setFirst] = useState('');
  const [stub, setStub] = useState('');
  const [salary, setSalary] = useState('');
  const [busy, setBusy] = useState(false);

  const invalid =
    !periodEnd || (stub !== '' && stub <= periodEnd) || (salary !== '' && salary <= periodEnd);

  const submit = async () => {
    setBusy(true);
    const ok = await onSave({ periodEnd, firstCutoff: first || null, stubDate: stub || null, salaryDate: salary || null });
    setBusy(false);
    if (ok) { setPeriodEnd(''); setFirst(''); setStub(''); setSalary(''); }
  };

  const edit = (e: PayrollEntry) => {
    setPeriodEnd(e.periodEnd); setFirst(e.firstCutoff ?? ''); setStub(e.stubDate ?? ''); setSalary(e.salaryDate ?? '');
  };

  return (
    <div className="space-y-4 pb-24" data-testid="admin-payroll">
      <h2 className="text-xl font-bold text-foreground">{L("مواعيد الرواتب (المدير)")}</h2>
      <p className="text-xs text-muted-foreground">
        {L("تظهر هذه المواعيد لكل الموظفين في «كشف الفترة»، وتحلّ محل تقديرهم الشخصي. أدخل فترة جديدة أول كل شهر.")}
      </p>

      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div>
          <label className="text-sm font-semibold">{L("القفل القديم (العمود الثالث في جدول الشركة)")}</label>
          <Input aria-label={L("يوم قفل الراتب")} type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
        </div>
        <div>
          <label className="text-sm font-semibold">{L("قفل الراتب المعتمد (التاريخ الأول)")}</label>
          <Input aria-label={L("التاريخ الأول")} type="date" value={first} onChange={(e) => setFirst(e.target.value)} />
        </div>
        <div>
          <label className="text-sm font-semibold">{L("نزول كعب الراتب")}</label>
          <Input aria-label={L("نزول كعب الراتب")} type="date" value={stub} onChange={(e) => setStub(e.target.value)} />
        </div>
        <div>
          <label className="text-sm font-semibold">{L("يوم إيداع الراتب في البنك")}</label>
          <Input aria-label={L("نزول الراتب")} type="date" value={salary} onChange={(e) => setSalary(e.target.value)} />
        </div>
        {(stub !== '' && stub <= periodEnd) || (salary !== '' && salary <= periodEnd) ? (
          <div className="text-xs text-destructive">{L("كعب الراتب والراتب يجب أن يكونا بعد يوم قفل الراتب.")}</div>
        ) : null}
        {error && <div className="text-xs text-destructive" role="alert">{L("تعذّر الحفظ:")}{' '}{error}</div>}
        <button
          onClick={submit}
          disabled={invalid || busy}
          className="w-full rounded-xl bg-primary text-primary-foreground py-3 font-bold disabled:opacity-50"
        >
          {busy ? L("جارٍ الحفظ…") : L("حفظ الموعد")}
        </button>
        <p className="text-[11px] text-muted-foreground">{L("إن وُجدت فترة بنفس يوم قفل الراتب فسيُعدَّل موعدها.")}</p>
      </div>

      <div className="space-y-2">
        {[...entries].reverse().map((e) => (
          <div key={e.periodEnd} className="rounded-xl border border-border bg-card p-3">
            <div className="flex items-center justify-between">
              <button onClick={() => edit(e)} className="text-start flex-1">
                <div className="font-semibold text-sm">{L("قفل الراتب:")}{' '}{fmt(e.firstCutoff ?? null)}</div>
                <div className="text-xs text-muted-foreground">{L("القديم:")}{' '}{fmt(e.periodEnd)}</div>
                <div className="text-xs text-muted-foreground">{L("كعب الراتب:")}{' '}{fmt(e.stubDate)}</div>
                <div className="text-xs text-muted-foreground">{L("الراتب:")}{' '}{fmt(e.salaryDate)}</div>
              </button>
              <button aria-label={L("حذف الفترة")} onClick={() => onRemove(e.periodEnd)}>
                <Trash2 className="w-4 h-4 text-destructive" />
              </button>
            </div>
          </div>
        ))}
        {entries.length === 0 && <div className="text-sm text-muted-foreground">{L("لا مواعيد معلنة بعد.")}</div>}
      </div>
    </div>
  );
}
