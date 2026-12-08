import { L } from '@/i18n/L';
import { useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { ANNUAL_PRESETS, AnnualKind, AnnualPayment, annualAmount, nextAnnualDate } from '@/utils/annualPayments';
import { toArabicNumerals } from '@/utils/shiftCalculator';
import { format } from 'date-fns';

interface Props {
  items: AnnualPayment[];
  basic: number | null;
  onChange: (list: AnnualPayment[]) => void;
}

const n = (x: number) => toArabicNumerals(Math.round(x * 100) / 100);

/** دفعاتي السنوية: بدل إجازة وراتب 13 ومكافآت. محلية على الجهاز، وتظهر قادمةً في «العداد» */
export function AnnualPaymentsEditor({ items, basic, onChange }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const patch = (id: string, p: Partial<AnnualPayment>) => onChange(items.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const add = (make: () => Omit<AnnualPayment, 'id'>) => {
    const id = `ap-${Date.now().toString(36)}`;
    onChange([...items, { ...make(), id }]);
    setOpen(id);
  };
  const today = new Date();

  return (
    <div data-testid="annual-payments" className="rounded-lg border border-border/60 p-3 space-y-2">
      <div className="text-sm font-semibold">{L("دفعاتي السنوية")}</div>
      <p className="text-[11px] text-muted-foreground">{L("بدل الإجازة وراتب 13 والمكافآت. تظهر قبل موعدها في «العداد» بمبلغها المتوقع. تبقى على جهازك.")}</p>
      {items.map((p) => {
        const d = nextAnnualDate(p, today);
        const amt = annualAmount(p, basic);
        const isOpen = open === p.id;
        return (
          <div key={p.id} data-testid="annual-item" className="rounded-lg border border-border p-2 space-y-2">
            <button type="button" className="flex w-full items-center justify-between text-start text-sm" onClick={() => setOpen(isOpen ? null : p.id)}>
              <span className="font-semibold">{p.name}</span>
              <span className="text-[11px] text-muted-foreground">
                {amt != null ? L("{0} ريال", n(amt)) : L("المبلغ غير محدد")} · {d ? format(d, 'dd/MM/yyyy') : L("الموعد غير محدد")}
              </span>
            </button>
            {isOpen && (
              <div className="space-y-2">
                <Input value={p.name} onChange={(e) => patch(p.id, { name: e.target.value.slice(0, 40) })} aria-label={L("الاسم")} />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs font-semibold">
                    {L("النوع")}
                    <select className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm" value={p.kind}
                      onChange={(e) => patch(p.id, { kind: e.target.value as AnnualKind })}>
                      <option value="basic_multiple">{L("مضاعف البيسك")}</option>
                      <option value="fixed">{L("مبلغ ثابت")}</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold">
                    {p.kind === 'fixed' ? L("المبلغ (ريال)") : L("المضاعف (1 = بيسك كامل)")}
                    <Input type="number" inputMode="decimal" min="0" step="0.01" value={p.value || ''}
                      onChange={(e) => patch(p.id, { value: Math.max(0, parseFloat(e.target.value) || 0) })} />
                  </label>
                </div>
                {p.rule === 'ramadan_plus' ? (
                  <label className="text-xs font-semibold block">
                    {L("بعد بداية رمضان بكم يوم (تقدير)")}
                    <Input type="number" min="0" max="40" value={p.ruleDays ?? 13}
                      onChange={(e) => patch(p.id, { ruleDays: Math.min(40, Math.max(0, parseInt(e.target.value) || 0)) })} />
                  </label>
                ) : (
                  <label className="text-xs font-semibold block">
                    {L("الموعد المتوقع (اختياري)")}
                    <Input type="date" value={p.date ?? ''} onChange={(e) => patch(p.id, { date: e.target.value || null })} />
                  </label>
                )}
                <label className="flex items-center justify-between text-sm">
                  {L("تتكرر كل سنة")}
                  <input type="checkbox" checked={p.yearly} onChange={(e) => patch(p.id, { yearly: e.target.checked })} />
                </label>
                <button type="button" onClick={() => { onChange(items.filter((x) => x.id !== p.id)); setOpen(null); }}
                  className="flex items-center gap-1 text-xs font-bold text-destructive" data-testid="annual-delete">
                  <Trash2 className="h-3.5 w-3.5" />{' '}{L("حذف")}
                </button>
              </div>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-1.5">
        {ANNUAL_PRESETS.filter((pr) => !items.some((x) => x.name === pr.key)).map((pr) => (
          <button key={pr.key} type="button" onClick={() => add(pr.make)} data-testid="annual-add"
            className="flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-bold text-primary">
            <Plus className="h-3 w-3" /> {pr.key}
          </button>
        ))}
        <button type="button" onClick={() => add(() => ({ name: L("دفعة جديدة"), kind: 'fixed', value: 0, date: null, yearly: false }))}
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-bold text-primary">
          <Plus className="h-3 w-3" />{' '}{L("أخرى")}
        </button>
      </div>
    </div>
  );
}
