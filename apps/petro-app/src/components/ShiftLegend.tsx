import { L } from '@/i18n/L';
import { ShiftType, SHIFT_LABELS } from '@/types/shift';
import { cn } from '@/lib/utils';

const shiftTypes: ShiftType[] = ['morning', 'afternoon', 'night', 'off'];

const shiftColors: Record<ShiftType, string> = {
  morning: 'bg-amber-500',
  afternoon: 'bg-orange-500',
  night: 'bg-indigo-500',
  off: 'bg-gray-400',
};

const shiftLabelsShort: Record<ShiftType, string> = {
  morning: L("ص"),
  afternoon: L("م"),
  night: L("ل"),
  off: L("ر"),
};

export function ShiftLegend() {
  return (
    <div className="bg-card rounded-lg border border-border p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-muted-foreground mb-3">{L("دليل الورديات")}</h3>
      <div className="grid grid-cols-2 gap-3">
        {shiftTypes.map((type) => (
          <div key={type} className="flex items-center gap-2">
            <div className={cn(
              'w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white',
              shiftColors[type]
            )}>
              {shiftLabelsShort[type]}
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-medium text-foreground">{SHIFT_LABELS[type]}</span>
            </div>
          </div>
        ))}
      </div>
      
      {/* Event Legend */}
      <div className="mt-4 pt-3 border-t border-border">
        <h3 className="text-sm font-semibold text-muted-foreground mb-2">{L("دليل الأحداث")}</h3>
        <div className="flex flex-wrap gap-3">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-event-holiday" />
            <span className="text-xs text-muted-foreground">{L("عطلة رسمية")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-event-salary" />
            <span className="text-xs text-muted-foreground">{L("يوم الراتب")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-event-occasion" />
            <span className="text-xs text-muted-foreground">{L("مناسبة")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
