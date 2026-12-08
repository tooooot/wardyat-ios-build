import { L } from '@/i18n/L';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { PaySettings, HoursSystem, HOURS_12_AVAILABLE } from '@/utils/payPeriod';

interface Props {
  settings: PaySettings;
  onUpdate: (patch: Partial<PaySettings>) => void;
  onDone: () => void;
}

type Step = {
  id: string;
  q: string;
  why: string;
  kind: 'hours' | 'number' | 'yesno';
  field: keyof PaySettings;
  unit?: string;
  /** الجواب «نعم» يعني تعطيل الحقل */
  invert?: boolean;
};

const STEPS: Step[] = [
  { id: 'hours', q: L("ما نظام دوامك؟"), why: L("٨ ساعات: العمل الإضافي ×١٫٥ · ١٢ ساعة: العمل الإضافي بساعته"), kind: 'hours', field: 'hoursSystem' },
  { id: 'basic', q: L("كم راتبك الأساسي؟"), why: L("منه تُحسب البدلات وسعر الساعة والخصومات"), kind: 'number', field: 'basicSalary', unit: L("ريال / شهر") },
  { id: 'grade', q: L("ما درجتك الوظيفية؟"), why: L("تحدد بدل الشيفت"), kind: 'number', field: 'grade' },
  { id: 'housing', q: L("هل تسكن في سكن الشركة؟"), why: L("إن كنت ساكناً لا يُحسب لك بدل السكن"), kind: 'yesno', field: 'livesInHousing' },
  { id: 'loan', q: L("هل عليك قرض إسكان؟"), why: L("يُخصم من راتبك كل شهر"), kind: 'yesno', field: 'homeLoan' },
  { id: 'car', q: L("هل عندك سيارة من الشركة؟"), why: L("من عنده سيارة لا يُحسب له بدل المواصلات"), kind: 'yesno', field: 'allowTransport', invert: true },
  { id: 'security', q: L("هل تعمل في الأمن؟"), why: L("موظفو الأمن لهم بدل خطر"), kind: 'yesno', field: 'security' },
  { id: 'savings', q: L("كم ادخارك الشهري؟"), why: L("اتركه فارغاً إن لم يكن لديك"), kind: 'number', field: 'savings', unit: L("ريال / شهر") },
];

/** أسئلة البداية لكعب الراتب: سؤال واحد في كل شاشة، وكل سؤال يمكن تخطّيه */
export function PayWizard({ settings, onUpdate, onDone }: Props) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const next = () => (last ? onDone() : setI(i + 1));
  const val = settings[step.field];

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-card p-5" data-testid="pay-wizard">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{L("سؤال")}{' '}{i + 1}{' '}{L("من")}{' '}{STEPS.length}</span>
        <button onClick={onDone} className="rounded-full bg-secondary px-3 py-1 font-semibold text-foreground/80" data-testid="wizard-skip-all">{L("تخطّي الكل")}</button>
      </div>
      <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
        <div className="h-full bg-primary transition-all" style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} />
      </div>
      <div>
        <div className="text-lg font-bold">{step.q}</div>
        <div className="text-xs text-muted-foreground mt-1">{step.why}</div>
      </div>

      {step.kind === 'hours' && (
        <div className="flex gap-2">
          {([8, 12] as HoursSystem[]).map((h) => (
            <button key={h} disabled={h === 12 && !HOURS_12_AVAILABLE} data-testid={`wiz-hours-${h}`} onClick={() => { onUpdate({ hoursSystem: h }); next(); }}
              className={`flex-1 rounded-xl border p-4 text-base font-bold disabled:opacity-50 ${settings.hoursSystem === h ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
              {h}{' '}{L("ساعة")}{h === 12 && !HOURS_12_AVAILABLE ? <span className="block text-[11px] font-normal">{L("غير متاح مؤقتاً")}</span> : null}
            </button>
          ))}
        </div>
      )}

      {step.kind === 'number' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Input type="number" inputMode="decimal" autoFocus data-testid={`wiz-${step.id}`}
              value={(val as number | null) ?? ''}
              onChange={(e) => {
                const v = e.target.value === '' ? null : parseFloat(e.target.value);
                onUpdate({ [step.field]: step.field === 'grade' && v != null ? Math.round(v) : v } as Partial<PaySettings>);
              }} />
            {step.unit && <span className="text-xs text-muted-foreground whitespace-nowrap">{step.unit}</span>}
          </div>
          <button data-testid="wiz-next" onClick={next} className="w-full rounded-xl bg-primary py-3 font-bold text-primary-foreground">
            {last ? L("إنهاء") : L("التالي")}
          </button>
        </div>
      )}

      {step.kind === 'yesno' && (
        <div className="flex gap-2">
          {([[true, L("نعم")], [false, L("لا")]] as [boolean, string][]).map(([v, label]) => (
            <button key={label} data-testid={`wiz-${step.id}-${v ? 'yes' : 'no'}`} onClick={() => { onUpdate({ [step.field]: step.invert ? !v : v } as Partial<PaySettings>); next(); }}
              className="flex-1 rounded-xl border border-border p-4 text-base font-bold active:scale-95">
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex justify-between text-sm">
        <button disabled={i === 0} onClick={() => setI(i - 1)} className="text-muted-foreground disabled:opacity-30">{L("السابق")}</button>
        <button onClick={next} className="text-muted-foreground" data-testid="wiz-skip">{L("تخطّي هذا السؤال")}</button>
      </div>
    </div>
  );
}
