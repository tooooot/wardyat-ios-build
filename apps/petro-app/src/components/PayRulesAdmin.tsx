import { useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { PayRules, DEFAULT_PAY_RULES } from '@/utils/payPeriod';

const FIELDS: { key: keyof PayRules; label: string; hint?: string }[] = [
  { key: 'shiftAllowanceLow', label: 'بدل الشيفت (الدرجات الأدنى) ريال', hint: 'من درجة البدء حتى ما قبل الدرجة العليا' },
  { key: 'shiftAllowanceHigh', label: 'بدل الشيفت (الدرجات العليا) ريال' },
  { key: 'shiftMinGrade', label: 'أول درجة تستحق بدل الشيفت' },
  { key: 'shiftHighGrade', label: 'الدرجة التي يبدأ منها البدل الأعلى' },
  { key: 'transportPct', label: 'بدل المواصلات % من البيسك' },
  { key: 'housingPct', label: 'بدل السكن % من البيسك' },
  { key: 'housingMinYearly', label: 'حد أدنى سنوي لبدل السكن (ريال)' },
  { key: 'sanedPct', label: 'ساند %' },
  { key: 'gosiPct', label: 'التأمينات %' },
  { key: 'homeLoanPct', label: 'خصم الهوم لون % من البيسك' },
  { key: 'stubDaysBefore', label: 'كعب الشيك ينزل قبل الراتب بـ (يوم)', hint: '0 = غير محدد' },
  { key: 'hazardPct', label: 'بدل الخطر % من البيسك (للأمن)' },
  { key: 'hourDivisor', label: 'قاسم سعر الساعة (البيسك ÷ هذا)', hint: 'الافتراضي 248 ساعة في الشهر' },
];

/** للأدمن فقط: القيم الثابتة التي يقرؤها كل المستخدمين تلقائياً */
export function PayRulesAdmin({ rules, onSave }: { rules: PayRules; onSave: (r: PayRules) => Promise<string | null> }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, String(v)])));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const next = { ...DEFAULT_PAY_RULES } as any;
    for (const f of FIELDS) {
      const v = parseFloat(draft[f.key]);
      if (!Number.isFinite(v) || v < 0) { toast.error(`قيمة غير صحيحة: ${f.label}`); return; }
      next[f.key] = v;
    }
    if (next.hourDivisor <= 0) { toast.error('القاسم يجب أن يكون أكبر من صفر'); return; }
    setBusy(true);
    const err = await onSave(next as PayRules);
    setBusy(false);
    if (err) toast.error('تعذّر الحفظ (يلزم دخولك كمدير)'); else toast.success('تم حفظ القواعد، وتصل كل المستخدمين عند فتح التطبيق');
  };

  return (
    <div data-testid="pay-rules-admin" className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold text-foreground">قواعد البدلات والخصومات</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">
        هذه القيم ثابتة لكل الموظفين: تصلهم تلقائياً ولا يعدّلونها. الموظف يدخل فقط بيسكه ودرجته وحالته (سكن/هوم لون/ادخار).
      </p>
      {FIELDS.map((f) => (
        <label key={f.key} className="block text-sm">
          <span className="text-muted-foreground">{f.label}</span>
          <Input type="number" inputMode="decimal" value={draft[f.key] ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
          {f.hint && <span className="text-[11px] text-muted-foreground">{f.hint}</span>}
        </label>
      ))}
      <button data-testid="rules-save" disabled={busy} onClick={save}
        className="w-full rounded-lg bg-primary py-2 text-sm text-primary-foreground disabled:opacity-50">حفظ القواعد</button>
    </div>
  );
}
