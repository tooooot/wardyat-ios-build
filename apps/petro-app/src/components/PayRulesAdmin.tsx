import { L } from '@/i18n/L';
import { useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { PayRules, DEFAULT_PAY_RULES } from '@/utils/payPeriod';

const FIELDS: { key: keyof PayRules; label: string; hint?: string }[] = [
  { key: 'shiftAllowanceLow', label: L("بدل الشيفت (الدرجات الأدنى) ريال"), hint: L("من درجة البدء حتى ما قبل الدرجة العليا") },
  { key: 'shiftAllowanceHigh', label: L("بدل الشيفت (الدرجات العليا) ريال") },
  { key: 'shiftMinGrade', label: L("أول درجة تستحق بدل الشيفت") },
  { key: 'shiftHighGrade', label: L("الدرجة التي يبدأ منها البدل الأعلى") },
  { key: 'transportPct', label: L("بدل المواصلات % من البيسك") },
  { key: 'homeLoanPct', label: L("خصم قرض الإسكان % من البيسك") },
  { key: 'stubDaysBefore', label: L("كعب الراتب ينزل قبل الراتب بـ (يوم)"), hint: L("0 = غير محدد") },
  { key: 'hazardPct', label: L("بدل الخطر % من البيسك (للأمن)") },
];

/** للأدمن فقط: القيم الثابتة التي يقرؤها كل المستخدمين تلقائياً */
export function PayRulesAdmin({ rules, onSave }: { rules: PayRules; onSave: (r: PayRules) => Promise<string | null> }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, String(v)])));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const next = { ...rules } as any; // الحقول المحذوفة من الشاشة تبقى بقيمها المحفوظة
    for (const f of FIELDS) {
      const v = parseFloat(draft[f.key]);
      if (!Number.isFinite(v) || v < 0) { toast.error(L("قيمة غير صحيحة: {0}", f.label)); return; }
      next[f.key] = v;
    }
    setBusy(true);
    const err = await onSave(next as PayRules);
    setBusy(false);
    if (err) toast.error(L("تعذّر الحفظ (يلزم دخولك كمدير)")); else toast.success(L("تم حفظ القواعد، وتصل كل المستخدمين عند فتح التطبيق"));
  };

  return (
    <div data-testid="pay-rules-admin" className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold text-foreground">{L("قواعد البدلات والخصومات")}</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">
        {L("هذه القيم ثابتة لكل الموظفين: تصلهم تلقائياً ولا يعدّلونها. الموظف يدخل فقط راتبه الأساسي ودرجته وحالته (سكن/قرض الإسكان/ادخار).")}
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
        className="w-full rounded-lg bg-primary py-2 text-sm text-primary-foreground disabled:opacity-50">{L("حفظ القواعد")}</button>
    </div>
  );
}
