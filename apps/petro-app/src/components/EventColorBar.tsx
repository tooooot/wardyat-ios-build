/**
 * EventColorBar — explains the colored strips shown under days in the calendar.
 * Reads from the shared eventColors source so legend stays in sync with the
 * actual rendering.
 */
import { useTranslation } from 'react-i18next';
import { COLOR_META, EventKind } from '@/utils/eventColors';

// Legend order — most user-relevant kinds first
const ORDERED: EventKind[] = [
  'salary',
  'national_day',
  'founding_day',
  'eid_fitr',
  'eid_adha',
  'school',
  'school_eid',
  'citizen_account',
  'vacation',
];

export const EventColorBar = () => {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar') ?? true;
  return (
    <div className="overflow-x-auto hide-scrollbar -mx-1 px-1">
      <div className="flex items-center gap-2 py-1.5 min-w-max">
        {ORDERED.map((k) => {
          const m = COLOR_META[k];
          return (
            <div
              key={k}
              className="flex items-center gap-1.5 bg-card border border-border rounded-full px-2.5 py-1 text-[11px] font-medium"
            >
              <span className={`w-2 h-2 rounded-full ${m.strip}`} />
              <span>{isAr ? m.arLabel : m.enLabel}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
