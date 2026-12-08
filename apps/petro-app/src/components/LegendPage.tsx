import { L } from '@/i18n/L';
import { ShiftLegend } from './ShiftLegend';

export function LegendPage() {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-foreground mb-6">{L("شرح الرموز")}</h2>
      <ShiftLegend />
    </div>
  );
}
