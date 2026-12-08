import { L } from '@/i18n/L';
import { useState } from 'react';
import { format } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { CustomSchedule, ScheduleBlock, ShiftType } from '@/types/shift';
import { customCycleLength, customDayInCycle, getCustomShift } from '@/utils/shiftCalculator';
import { toArabicNumerals } from '@/utils/shiftCalculator';
import { HOURS_12_AVAILABLE } from '@/utils/payPeriod';

interface Props {
  custom: CustomSchedule | null | undefined;
  onChange: (c: CustomSchedule | null) => void;
  /** يُستدعى عند اختيار قالب له نظام ساعات (مثل 12 ساعة) */
  onHoursSystem?: (h: 8 | 12) => void;
}

const TYPE_LABEL: Record<ShiftType, string> = { morning: L("صباح"), afternoon: L("عصر"), night: L("ليل"), off: L("راحة") };
const TYPE_STYLE: Record<ShiftType, string> = {
  morning: 'bg-amber-100 text-amber-800',
  afternoon: 'bg-orange-200 text-orange-800',
  night: 'bg-indigo-100 text-indigo-800',
  off: 'bg-gray-100 text-gray-600',
};

// القالب غير مؤكَّد من الشركة: صباح ٧ / راحة ٣ / ليل ٧ / راحة ٤ (٢١ يوماً)، ويمكن تعديل كتله
const TEMPLATES: { id: string; name: string; hours: 8 | 12; blocks: ScheduleBlock[] }[] = [
  {
    id: 'seven-three',
    name: L("٧ صباح – ٣ راحة – ٧ ليل – ٤ راحة (١٢ ساعة)"),
    hours: 12,
    blocks: [
      { type: 'morning', days: 7 }, { type: 'off', days: 3 },
      { type: 'night', days: 7 }, { type: 'off', days: 4 },
    ],
  },
];

const todayKey = () => format(new Date(), 'yyyy-MM-dd');
const clampDays = (n: number) => Math.min(60, Math.max(1, Math.round(n) || 1));

export function CustomScheduleEditor({ custom, onChange, onHoursSystem }: Props) {
  const enabled = !!custom && custom.blocks.length > 0;
  const [draftEnabled, setDraftEnabled] = useState(enabled);
  const on = enabled || draftEnabled;

  const setBlocks = (blocks: ScheduleBlock[]) => {
    if (blocks.length === 0) { onChange(null); setDraftEnabled(true); return; }
    const len = blocks.reduce((n, b) => n + b.days, 0);
    onChange({
      blocks,
      anchorDate: custom?.anchorDate ?? todayKey(),
      anchorIndex: Math.min(custom?.anchorIndex ?? 0, len - 1),
    });
  };

  const toggle = (v: boolean) => {
    setDraftEnabled(v);
    if (!v) onChange(null);
  };

  const applyTemplate = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    onChange({ blocks: t.blocks.map((b) => ({ ...b })), anchorDate: todayKey(), anchorIndex: 0 });
    onHoursSystem?.(t.hours);
  };

  const len = custom ? customCycleLength(custom) : 0;
  const dayNow = custom ? customDayInCycle(new Date(), custom) + 1 : 1;

  const setToday = (n: number) => {
    if (!custom) return;
    const v = Math.min(len, Math.max(1, Math.round(n) || 1));
    onChange({ ...custom, anchorDate: todayKey(), anchorIndex: v - 1 });
  };

  const preview = custom
    ? Array.from({ length: 14 }, (_, i) => getCustomShift(new Date(Date.now() + i * 86400000), custom))
    : [];

  return (
    <div className="space-y-3" data-testid="custom-schedule">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-foreground">{L("جدول دوام مخصص")}</h3>
          <p className="text-xs text-muted-foreground">
            {L("لمن دوامه مختلف عن الجدول المعتاد (مثل ٧ و٣). متوقف افتراضياً، وإيقافه يعيد جدولك المعتاد كما هو.")}
          </p>
        </div>
        <Switch aria-label={L("تفعيل الجدول المخصص")} checked={on} onCheckedChange={toggle} />
      </div>

      {on && (
        <div className="rounded-xl border border-border bg-card p-3 space-y-4">
          <div className="space-y-2">
            <div className="text-sm font-semibold">{L("قوالب جاهزة")}</div>
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                disabled={t.hours === 12 && !HOURS_12_AVAILABLE}
                onClick={() => applyTemplate(t.id)}
                className="w-full rounded-lg border border-primary/40 text-primary text-sm p-2 text-start disabled:opacity-50"
              >
                {t.name}{t.hours === 12 && !HOURS_12_AVAILABLE ? L(" — غير متاح مؤقتاً") : ''}
              </button>
            ))}
            <p className="text-[11px] text-muted-foreground">{L("القالب يضبط نظام الساعات على ١٢. عدّل الكتل إن اختلف جدولك.")}</p>
          </div>

          {custom && (
            <>
              <div className="space-y-2">
                <div className="text-sm font-semibold">{L("كتل الدورة (")}{toArabicNumerals(len)}{' '}{L("يوماً)")}</div>
                {custom.blocks.map((b, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <select
                      aria-label={L("نوع الكتلة {0}", i + 1)}
                      value={b.type}
                      onChange={(e) => setBlocks(custom.blocks.map((x, j) => (j === i ? { ...x, type: e.target.value as ShiftType } : x)))}
                      className="flex-1 rounded-lg border border-border bg-card px-2 py-2 text-sm"
                    >
                      {(Object.keys(TYPE_LABEL) as ShiftType[]).map((t) => (
                        <option key={t} value={t}>{TYPE_LABEL[t]}</option>
                      ))}
                    </select>
                    <Input
                      aria-label={L("أيام الكتلة {0}", i + 1)}
                      className="w-20"
                      type="number" min="1" max="60"
                      value={b.days}
                      onChange={(e) => setBlocks(custom.blocks.map((x, j) => (j === i ? { ...x, days: clampDays(parseInt(e.target.value)) } : x)))}
                    />
                    <span className="text-xs text-muted-foreground">{L("يوم")}</span>
                    <button aria-label={L("حذف الكتلة {0}", i + 1)} onClick={() => setBlocks(custom.blocks.filter((_, j) => j !== i))}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => setBlocks([...custom.blocks, { type: 'off', days: 1 }])}
                  className="flex items-center gap-1 text-sm text-primary font-semibold"
                >
                  <Plus className="w-4 h-4" />{' '}{L("إضافة كتلة")}
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-semibold">{L("أنا اليوم في اليوم رقم (من")}{' '}{toArabicNumerals(len)}{L(") من الدورة")}</label>
                <Input
                  aria-label={L("اليوم الحالي من الدورة")}
                  type="number" min="1" max={len}
                  value={dayNow}
                  onChange={(e) => setToday(parseInt(e.target.value))}
                />
                <p className="text-[11px] text-muted-foreground">{L("يُحسب جدولك كله منه، فلا تحتاج لتاريخ بداية.")}</p>
              </div>

              <div>
                <div className="text-sm font-semibold mb-1">{L("معاينة أسبوعين")}</div>
                <div className="grid grid-cols-7 gap-1" data-testid="custom-preview">
                  {preview.map((t, i) => (
                    <div key={i} className={`rounded text-center text-[11px] py-1 ${TYPE_STYLE[t]} ${i === 0 ? 'ring-2 ring-primary' : ''}`}>
                      {TYPE_LABEL[t]}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
