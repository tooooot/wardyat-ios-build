import { L } from '@/i18n/L';
/**
 * CountdownsPage — flat list sorted by proximity (closest first).
 * Each row shows the event title, a small category icon, and "remaining X days"
 * prominently. Multi-day events show their date range, not one row per day.
 * Citizen-account: only the next 2 upcoming months are shown to avoid clutter.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarEvent } from '@/types/shift';
import { getDaysUntilSalary, toArabicNumerals } from '@/utils/shiftCalculator';
import { Calendar } from 'lucide-react';
import { differenceInDays, parseISO, startOfDay, isAfter, format } from 'date-fns';
import { ar, enUS } from 'date-fns/locale';
import { classifyEvent, COLOR_META, EventKind } from '@/utils/eventColors';
import { PayrollEntry, nextDates } from '@/utils/payrollCalendar';
import { AnnualUpcoming } from '@/utils/annualPayments';

interface CountdownsPageProps {
  salaryDay: number;
  events: CalendarEvent[];
  /** مواعيد الشركة المعلنة (قفل الراتب / كعب الراتب / الراتب) */
  payroll?: PayrollEntry[];
  /** دفعاتي السنوية القادمة من «كعب الراتب» */
  annual?: AnnualUpcoming[];
}

const TIME_FILTERS = [
  { key: 'month', i18nKey: 'countdowns.thisMonth', maxDays: 30 },
  { key: 'three', i18nKey: 'countdowns.next90',    maxDays: 90 },
  { key: 'year',  i18nKey: 'countdowns.nextYear',  maxDays: 365 },
  { key: 'all',   i18nKey: 'countdowns.all',       maxDays: 99999 },
] as const;

interface Row {
  id: string;
  title: string;
  daysLeft: number;
  kind: EventKind;
  date: Date;
  /** "start" | "end" | "single" — used for label prefix */
  variant: 'start' | 'end' | 'single';
  /** Other events active on this same date (excluding the row's own event) */
  overlaps: { title: string; kind: EventKind }[];
  /** Source event id — used to dedupe overlap-with-self */
  sourceEventId?: string;
  /** المهام/الملاحظة التي أدخلها المسؤول للمناسبة */
  note?: string;
}

export function CountdownsPage({ salaryDay, events, payroll = [], annual = [] }: CountdownsPageProps) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar') ?? true;
  const num = (n: number) => (isAr ? toArabicNumerals(n) : String(n));
  const locale = isAr ? ar : enUS;
  const payDates = useMemo(() => (payroll.length ? nextDates(new Date(), payroll) : null), [payroll]);
  const [timeFilter, setTimeFilter] = useState<typeof TIME_FILTERS[number]['key']>('year');
  const [cat, setCat] = useState<'all' | 'eid' | 'school' | 'occasion' | 'citizen'>('all');

  const rows = useMemo(() => {
    const today = startOfDay(new Date());
    const items: Row[] = [];

    // Salary — always first card
    items.push({
      id: 'salary-next',
      title: t('countdowns.salaryNext'),
      daysLeft: getDaysUntilSalary(salaryDay),
      kind: 'salary',
      date: new Date(today.getFullYear(), today.getMonth(), today.getDate() + getDaysUntilSalary(salaryDay)),
      variant: 'single',
      overlaps: [],
    });

    // Pre-compute parsed event ranges for overlap checks
    const ranges = events
      .map((ev) => {
        try {
          const s = parseISO(ev.date);
          const e = ev.endDate ? parseISO(ev.endDate) : s;
          return { ev, start: s, end: e, kind: classifyEvent(ev) };
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => !!x);

    /** Returns OTHER events active on the given date (excluding the source event id). */
    const overlapsOn = (date: Date, sourceId?: string) =>
      ranges
        .filter((r) => r.ev.id !== sourceId && date >= r.start && date <= r.end)
        .map((r) => ({ title: r.ev.title, kind: r.kind }));

    for (const ev of events) {
      try {
        const start = parseISO(ev.date);
        const end = ev.endDate ? parseISO(ev.endDate) : start;
        const isMulti = differenceInDays(end, start) >= 1;
        const kind = classifyEvent(ev);

        // Skip events fully in the past BEFORE counting toward citizen limit
        if (!isAfter(end, today)) continue;


        if (isMulti) {
          if (isAfter(start, today)) {
            items.push({
              id: `${ev.id}-start`,
              title: ev.title, // ← clean: variant badge handles "start" labeling
              daysLeft: differenceInDays(start, today),
              kind,
              date: start,
              variant: 'start',
              sourceEventId: ev.id,
              overlaps: overlapsOn(start, ev.id),
              note: ev.description,
            });
          }
          if (isAfter(end, today)) {
            items.push({
              id: `${ev.id}-end`,
              title: ev.title,
              daysLeft: differenceInDays(end, today),
              kind,
              date: end,
              variant: 'end',
              sourceEventId: ev.id,
              overlaps: overlapsOn(end, ev.id),
              note: ev.description,
            });
          }
        } else {
          if (!isAfter(start, today)) continue;
          items.push({
            id: ev.id,
            title: ev.title,
            daysLeft: differenceInDays(start, today),
            kind,
            date: start,
            variant: 'single',
            sourceEventId: ev.id,
            overlaps: overlapsOn(start, ev.id),
            note: ev.description,
          });
        }
      } catch {}
    }

    items.sort((a, b) => a.daysLeft - b.daysLeft);
    const filter = TIME_FILTERS.find((f) => f.key === timeFilter)!;
    const inCat = (k: EventKind) =>
      cat === 'all' ? true
      : cat === 'eid' ? ['eid_fitr', 'eid_adha', 'ramadan', 'national_day', 'founding_day'].includes(k)
      : cat === 'school' ? k === 'school' || k === 'school_eid'
      : cat === 'citizen' ? k === 'citizen_account'
      : ['personal', 'other', 'vacation'].includes(k);
    return items.filter((it) => it.daysLeft <= filter.maxDays && (it.kind === 'salary' ? cat === 'all' : inCat(it.kind)));
  }, [events, salaryDay, timeFilter, cat, t]);

  // Find the NEXT Eid (Fitr or Adha) anywhere in the future — independent of
  // the time-filter so users always see the Eid countdown.
  const nextEid = useMemo(() => {
    const today = startOfDay(new Date());
    let best: { kind: EventKind; date: Date; days: number; title: string } | null = null;
    for (const ev of events) {
      try {
        const start = parseISO(ev.date);
        if (!isAfter(start, today)) continue;
        const kind = classifyEvent(ev);
        if (kind !== 'eid_fitr' && kind !== 'eid_adha') continue;
        const d = differenceInDays(start, today);
        if (!best || d < best.days) {
          best = { kind, date: start, days: d, title: ev.title };
        }
      } catch {}
    }
    return best;
  }, [events]);

  return (
    <div className="flex-1 overflow-auto pb-20">
      <div className="px-4 pt-4">
        {/* Time filter tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2 hide-scrollbar">
          {TIME_FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setTimeFilter(f.key)}
              className={`flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-bold transition-all ${
                timeFilter === f.key ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground/70'
              }`}
            >
              {t(f.i18nKey)}
            </button>
          ))}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 hide-scrollbar" data-testid="countdown-cats">
          {([['all', L("الكل")], ['eid', L("أعياد ومناسبات وطنية")], ['school', L("مدرسية")], ['occasion', L("مناسبات")], ['citizen', L("حساب المواطن")]] as const).map(([k, label]) => (
            <button key={k} onClick={() => setCat(k)}
              className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-bold ${cat === k ? 'bg-foreground text-background' : 'bg-secondary text-foreground/70'}`}>{label}</button>
          ))}
        </div>

        <div className="text-xs text-muted-foreground mt-2 mb-4">
          {rows.length === 0 ? t('countdowns.noEvents') : t('countdowns.upcomingCount', { count: num(rows.length) as any })}
        </div>

        {/* مواعيد الراتب المعلنة */}
        {payDates && (payDates.cutoff || payDates.stub || payDates.salary) && (
          <div className="rounded-2xl border border-border bg-card p-3 mb-4 space-y-1.5" data-testid="payroll-countdown">
            <div className="text-xs text-muted-foreground">{L("مواعيد الراتب")}</div>
            {([[L("قفل الراتب"), payDates.cutoff], [L("كعب الراتب"), payDates.stub], [L("الراتب"), payDates.salary]] as const)
              .filter(([, u]) => u).map(([label, u]) => (
                <div key={label} className="flex items-center justify-between text-sm">
                  <span className="font-semibold">{label}</span>
                  <span>
                    {format(parseISO(u!.date), 'd MMMM', { locale })} · <b className="text-primary">{u!.daysLeft === 0 ? L("اليوم") : L("بعد {0} يوم", num(u!.daysLeft))}</b>
                  </span>
                </div>
              ))}
          </div>
        )}

        {/* دفعاتي السنوية */}
        {annual.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-3 mb-4 space-y-1.5" data-testid="annual-countdown">
            <div className="text-xs text-muted-foreground">{L("دفعاتي السنوية")}</div>
            {annual.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold">{a.name}{a.amount != null ? L(" · {0} ريال", num(Math.round(a.amount))) : ''}</span>
                <span className="whitespace-nowrap">
                  {a.date && a.daysLeft != null
                    ? <>{format(parseISO(a.date), 'd MMMM', { locale })} · <b className="text-primary">{a.daysLeft === 0 ? L("اليوم") : L("بعد {0} يوم", num(a.daysLeft))}</b></>
                    : <span className="text-muted-foreground">{L("الموعد غير محدد")}</span>}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* HERO Eid countdown — always visible regardless of filter */}
        {nextEid && (
          <div
            className={`relative overflow-hidden rounded-2xl mb-4 p-5 text-white shadow-lg ${
              nextEid.kind === 'eid_fitr'
                ? 'bg-gradient-to-br from-pink-500 via-pink-600 to-rose-700'
                : 'bg-gradient-to-br from-rose-500 via-rose-600 to-red-700'
            }`}
          >
            {/* Decorative crescents */}
            <div className="absolute -top-6 -left-6 text-7xl opacity-20 select-none">🌙</div>
            <div className="absolute -bottom-4 -right-4 text-7xl opacity-20 select-none">✨</div>

            <div className="relative flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs opacity-90 mb-1">
                  {isAr ? L("متبقي على") : 'Until'}
                </div>
                <div className="text-xl font-black leading-tight truncate">
                  {nextEid.title}
                </div>
                <div className="text-[11px] opacity-90 mt-1">
                  {format(nextEid.date, 'EEEE d MMMM yyyy', { locale })}
                </div>
              </div>
              <div className="flex-shrink-0 text-center bg-white/20 backdrop-blur-md rounded-2xl px-4 py-3 min-w-[80px]">
                <div className="text-4xl font-black leading-none">{num(nextEid.days)}</div>
                <div className="text-[10px] opacity-90 mt-1">{t('countdowns.day')}</div>
              </div>
            </div>
          </div>
        )}

        {/* Flat list — sorted by proximity */}
        <div className="space-y-2">
          {rows.map((r) => {
            const meta = COLOR_META[r.kind];
            const Icon = meta.Icon;
            const dateLabel = format(r.date, 'EEEE d MMM', { locale });
            const variantBadge =
              r.variant === 'start' ? 'bg-white/60 dark:bg-white/10' :
              r.variant === 'end'   ? 'bg-white/40 dark:bg-white/5' :
              '';
            return (
              <div
                key={r.id}
                className={`flex items-start gap-3 rounded-xl border ${meta.bg} ${meta.border} px-4 py-3`}
              >
                <div className={`flex-shrink-0 w-10 h-10 rounded-full bg-white/50 dark:bg-white/10 flex items-center justify-center ${meta.text} mt-0.5`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    {/* Verb prefix reads naturally with any title:
                        "تبدأ + إجازة نهاية العام" = "تبدأ إجازة نهاية العام" ✓
                        unlike "بداية إجازة نهاية…" which sounds wrong. */}
                    {r.variant === 'start' && (
                      <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">{L("▶ تبدأ")}</span>
                    )}
                    {r.variant === 'end' && (
                      <span className="text-[11px] font-black text-amber-600 dark:text-amber-400">{L("◀ تنتهي")}</span>
                    )}
                    <div className={`text-sm font-bold leading-tight ${meta.text}`}>{r.title}</div>
                  </div>
                  <div className="text-[11px] text-foreground/60 mt-0.5">{dateLabel}</div>
                  {r.note && <div data-testid="countdown-note" className="text-xs mt-1 leading-relaxed whitespace-pre-line">{r.note}</div>}

                  {/* Overlap chips — other events active on this same date */}
                  {r.overlaps.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {r.overlaps.slice(0, 3).map((ov, i) => {
                        const ovMeta = COLOR_META[ov.kind];
                        const OvIcon = ovMeta.Icon;
                        return (
                          <span
                            key={i}
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${ovMeta.bg} ${ovMeta.border} ${ovMeta.text}`}
                            title={ov.title}
                          >
                            <OvIcon className="w-3 h-3" />
                            {/* Show short label from color meta — fits in chip */}
                            <span className="truncate max-w-[120px]">
                              {isAr ? ovMeta.arLabel : ovMeta.enLabel}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className={`flex-shrink-0 ${meta.text} ${variantBadge} rounded-lg px-2 py-1`}>
                  <div className="text-2xl font-black leading-none">{num(r.daysLeft)}</div>
                  <div className="text-[10px] opacity-80 text-center">{t('countdowns.day')}</div>
                </div>
              </div>
            );
          })}
        </div>

        {rows.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            <Calendar className="w-16 h-16 mx-auto opacity-30 mb-3" />
            <p className="text-sm">{t('countdowns.noEvents')}</p>
            <p className="text-xs mt-1">{t('countdowns.tryWider')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
