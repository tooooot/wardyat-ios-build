/**
 * DayDetailSheet — bottom sheet that shows everything about a clicked day:
 * shift, all events, hijri date. Replaces the silent onDayClick.
 */
import { LEAVE_TYPES, LeaveCode } from '@/utils/payPeriod';
import { format } from 'date-fns';
import { ar, enUS } from 'date-fns/locale';
import { Clock, Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { CalendarEvent, ShiftType, ShiftOverride } from '@/types/shift';
import { getHijriFullDate } from '@/utils/hijriConverter';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { eventMeta, classifyEvent } from '@/utils/eventColors';
import { clampHours, WorkLog, DetailKey } from '@/utils/workLogs';
import { DayType, HOURS_12_AVAILABLE } from '@/utils/payPeriod';

interface Props {
  open: boolean;
  onClose: () => void;
  date: Date | null;
  shiftType: ShiftType | null;
  events: CalendarEvent[];
  /** ساعات العمل الإضافي المسجّلة لهذا اليوم (null = لا عمل إضافي) */
  overtimeHours?: number | null;
  defaultOvertimeHours?: number;
  /** رمز الإجازة/الغياب المسجّل في هذا اليوم (تقطع مكافأة اليوم السابع) وتغييره؛ null يلغيه */
  leaveCode?: LeaveCode | null;
  onSetLeave?: (code: LeaveCode | null) => void;
  onSetOvertime?: (hours: number) => void;
  onClearOvertime?: () => void;
  /** ساعات ناقصة (تأخير/خروج مبكر) تُخصم من البيسك؛ null = لا شيء */
  shortHours?: number | null;
  onSetShortfall?: (hours: number) => void;
  onClearShortfall?: () => void;
  dayTypes?: DayType[];
  overtimeKindId?: string | null;
  onSetOvertimeKind?: (kindId: string | null) => void;
  overtimeDetails?: WorkLog | null;
  onSetDetails?: (patch: Partial<Record<DetailKey, string>>) => void;
  /** تعديل وردية هذا اليوم (تبديل/تغطية) وساعاتها 8 أو 12 */
  shiftOverride?: ShiftOverride | null;
  onSetShiftOverride?: (o: ShiftOverride | null) => void;
}

const shiftLabel: Record<ShiftType, { name: string; emoji: string; color: string }> = {
  morning:   { name: 'وردية صباحية',  emoji: '☀️', color: 'text-amber-600 dark:text-amber-300' },
  afternoon: { name: 'وردية عصرية',   emoji: '🌅', color: 'text-orange-600 dark:text-orange-300' },
  night:     { name: 'وردية ليلية',   emoji: '🌙', color: 'text-indigo-600 dark:text-indigo-300' },
  off:       { name: 'راحة',          emoji: '🛋️', color: 'text-gray-500' },
};

export const DayDetailSheet = ({ open, onClose, date, shiftType, events, overtimeHours = null, defaultOvertimeHours = 4, leaveCode = null, onSetLeave, onSetOvertime, onClearOvertime, shortHours = null, onSetShortfall, onClearShortfall, dayTypes = [], overtimeKindId = null, onSetOvertimeKind, overtimeDetails = null, onSetDetails, shiftOverride = null, onSetShiftOverride }: Props) => {
  const { i18n } = useTranslation();
  const [changing, setChanging] = useState(false);
  const [ovHours, setOvHours] = useState<8 | 12>(8);
  const isAr = i18n.language?.startsWith('ar') ?? true;
  const locale = isAr ? ar : enUS;
  if (!date) return null;
  const gregorian = format(date, 'EEEE، d MMMM yyyy', { locale });
  const hijri = getHijriFullDate(date);
  const shift = shiftType ? shiftLabel[shiftType] : null;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl max-h-[80vh] overflow-y-auto">
        <SheetHeader className="text-right">
          <SheetTitle className="text-lg font-bold">{gregorian}</SheetTitle>
          <div className="text-sm text-muted-foreground">{hijri}</div>
        </SheetHeader>

        {/* Shift card */}
        {shift && (
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-secondary/40 px-4 py-3">
            <div className="text-3xl">{shift.emoji}</div>
            <div>
              <div className="text-xs text-muted-foreground">الوردية</div>
              <div className={`text-base font-bold ${shift.color}`}>{shift.name}</div>
            </div>
          </div>
        )}

        {onSetShiftOverride && (
          <div className="mt-3 rounded-xl border border-border px-3 py-2.5" data-testid="shift-override">
            {shiftOverride && (
              <div className="mb-2 text-xs text-primary font-semibold">
                معدَّلة لهذا اليوم: {shiftLabel[shiftOverride.type].name} · {shiftOverride.hours} ساعة
              </div>
            )}
            {!changing ? (
              <div className="flex items-center justify-between">
                <button onClick={() => { setOvHours(shiftOverride?.hours ?? 8); setChanging(true); }} className="text-sm font-semibold text-primary">
                  غيّرت وردية اليوم (تبديل/تغطية)
                </button>
                {shiftOverride && (
                  <button onClick={() => { onSetShiftOverride(null); toast.success('رجعت وردية اليوم للأصل'); }} className="text-xs text-destructive font-semibold">
                    رجوع للأصل
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  {([8, 12] as const).map((h) => (
                    <button key={h} disabled={h === 12 && !HOURS_12_AVAILABLE} onClick={() => setOvHours(h)} aria-pressed={ovHours === h}
                      className={`flex-1 rounded-lg border py-1.5 text-sm disabled:opacity-50 ${ovHours === h ? 'border-primary bg-primary/10 text-primary font-bold' : 'border-border'}`}>
                      {h} ساعة{h === 12 && !HOURS_12_AVAILABLE ? ' (غير متاح مؤقتاً)' : ''}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['morning', 'afternoon', 'night', 'off'] as const).map((ty) => (
                    <button key={ty} data-testid={`override-${ty}`}
                      onClick={() => { onSetShiftOverride({ type: ty, hours: ovHours }); setChanging(false); toast.success(`تم: ${shiftLabel[ty].name}${ty === 'off' ? '' : ` (${ovHours} ساعة)`}`); }}
                      className="rounded-lg border border-border py-2 text-sm font-semibold active:scale-95">
                      {shiftLabel[ty].emoji} {shiftLabel[ty].name}
                    </button>
                  ))}
                </div>
                <button onClick={() => setChanging(false)} className="text-xs text-muted-foreground">إلغاء</button>
              </div>
            )}
          </div>
        )}

        {/* Overtime — ضغطتان: اليوم ثم «اشتغلت عملاً إضافياً» */}
        {onSetOvertime && (
          <div className="mt-3">
            {overtimeHours == null ? (
              <>
              <button
                onClick={() => { onSetOvertime(defaultOvertimeHours); toast.success(`تم تسجيل ${defaultOvertimeHours} ساعات عمل إضافي`); }}
                className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/40 px-4 py-3 text-primary font-bold active:scale-95 transition-transform"
              >
                <Clock className="w-5 h-5" />
                اشتغلت عملاً إضافياً
              </button>
              </>
            ) : (
              <div className="rounded-xl bg-primary/10 border border-primary/30 px-4 py-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-primary font-bold">
                    <Clock className="w-5 h-5" />
                    عمل إضافي
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      aria-label="أنقص نصف ساعة"
                      onClick={() => onSetOvertime(clampHours(overtimeHours - 0.5))}
                      className="w-8 h-8 rounded-full bg-card border border-border flex items-center justify-center active:scale-90"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-lg font-bold min-w-[3.5rem] text-center">{overtimeHours} س</span>
                    <button
                      aria-label="زد نصف ساعة"
                      onClick={() => onSetOvertime(clampHours(overtimeHours + 0.5))}
                      className="w-8 h-8 rounded-full bg-card border border-border flex items-center justify-center active:scale-90"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {dayTypes.length > 0 && onSetOvertimeKind && (
                  <select
                    aria-label="نوع اليوم"
                    value={overtimeKindId ?? ''}
                    onChange={(e) => onSetOvertimeKind(e.target.value || null)}
                    className="mt-3 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                  >
                    <option value="">يوم عادي</option>
                    {dayTypes.map((t) => (
                      <option key={t.id} value={t.id}>{t.name} (×{t.multiplier})</option>
                    ))}
                  </select>
                )}
                {onSetDetails && (
                  <details key={overtimeDetails?.date} className="mt-3 text-sm" data-testid="overtime-details">
                    <summary className="cursor-pointer font-semibold text-primary">تفاصيل اختيارية (تقوّي السجل كدليل)</summary>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <select aria-label="الوردية" defaultValue={overtimeDetails?.shift ?? ''} onChange={(e) => onSetDetails({ shift: e.target.value })} className="col-span-2 rounded-lg border border-border bg-card px-3 py-2">
                        <option value="">الوردية: غير محددة</option>
                        <option value="صباحية">صباحية</option>
                        <option value="عصر">عصر</option>
                        <option value="ليلية">ليلية</option>
                        <option value="نهارية">نهارية (يوم عمل)</option>
                      </select>
                      <label className="text-xs">دخول
                        <input type="time" defaultValue={overtimeDetails?.inTime ?? ''} onBlur={(e) => onSetDetails({ inTime: e.target.value })} className="mt-1 w-full rounded-lg border border-border bg-card px-2 py-2 text-sm" />
                      </label>
                      <label className="text-xs">خروج
                        <input type="time" defaultValue={overtimeDetails?.outTime ?? ''} onBlur={(e) => onSetDetails({ outTime: e.target.value })} className="mt-1 w-full rounded-lg border border-border bg-card px-2 py-2 text-sm" />
                      </label>
                      <input aria-label="المعتمِد" placeholder="من كلّفك/اعتمد (اسم)" maxLength={60} defaultValue={overtimeDetails?.approver ?? ''} onBlur={(e) => onSetDetails({ approver: e.target.value })} className="col-span-2 rounded-lg border border-border bg-card px-3 py-2" />
                      <input aria-label="السبب" placeholder="سبب العمل الإضافي (مثال: تغطية غياب)" maxLength={100} defaultValue={overtimeDetails?.reason ?? ''} onBlur={(e) => onSetDetails({ reason: e.target.value })} className="col-span-2 rounded-lg border border-border bg-card px-3 py-2" />
                    </div>
                  </details>
                )}
                <button
                  data-testid="overtime-save"
                  onClick={() => { toast.success(`تم حفظ العمل الإضافي (${overtimeHours} س)`); onClose(); }}
                  className="mt-3 w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground active:scale-95 transition-transform"
                >
                  حفظ
                </button>
                <button
                  onClick={onClearOvertime}
                  className="mt-2 text-xs text-destructive font-semibold"
                >
                  إلغاء العمل الإضافي لهذا اليوم
                </button>
              </div>
            )}
          </div>
        )}

        {/* ساعات ناقصة: تُخصم بالسالب من البيسك */}
        {onSetShortfall && (
          <div className="mt-3" data-testid="shortfall">
            {shortHours == null ? (
              <button
                onClick={() => { onSetShortfall(1); toast.success('سُجّلت ساعة ناقصة'); }}
                className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-destructive/40 px-4 py-3 text-destructive font-bold active:scale-95 transition-transform"
              >
                <Minus className="w-5 h-5" />
                ساعات ناقصة (تأخير / خروج مبكر)
              </button>
            ) : (
              <div className="rounded-xl bg-destructive/10 border border-destructive/30 px-4 py-3">
                <div className="flex items-center justify-between">
                  <div className="text-destructive font-bold">ساعات ناقصة (تُخصم من البيسك)</div>
                  <div className="flex items-center gap-3">
                    <button aria-label="أنقص نصف ساعة" onClick={() => shortHours <= 0.5 ? onClearShortfall?.() : onSetShortfall(shortHours - 0.5)}
                      className="w-8 h-8 rounded-full bg-card border border-border flex items-center justify-center active:scale-90"><Minus className="w-4 h-4" /></button>
                    <span className="text-lg font-bold min-w-[3.5rem] text-center">{shortHours} س</span>
                    <button aria-label="زد نصف ساعة" onClick={() => onSetShortfall(shortHours + 0.5)}
                      className="w-8 h-8 rounded-full bg-card border border-border flex items-center justify-center active:scale-90"><Plus className="w-4 h-4" /></button>
                  </div>
                </div>
                <button data-testid="shortfall-save" onClick={() => { toast.success(`تم حفظ الساعات الناقصة (${shortHours} س)`); onClose(); }}
                  className="mt-3 w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground active:scale-95 transition-transform">حفظ</button>
                <button onClick={onClearShortfall} className="mt-2 text-xs text-destructive font-semibold">إلغاء الساعات الناقصة</button>
              </div>
            )}
          </div>
        )}

        {onSetLeave && (
          <div className="mt-3 rounded-xl border border-border px-3 py-2.5">
            {leaveCode ? (
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">{leaveCode} Time — {LEAVE_TYPES.find((x) => x.code === leaveCode)?.label}</span>
                <button onClick={() => onSetLeave(null)} className="text-xs text-destructive font-semibold">إلغاء</button>
              </div>
            ) : (
              <>
                <div className="text-sm font-semibold text-muted-foreground mb-2">لم أداوم هذا اليوم؟</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {LEAVE_TYPES.map((l) => (
                    <button
                      key={l.code}
                      onClick={() => onSetLeave(l.code)}
                      className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2 text-sm active:scale-95 transition-transform"
                    >
                      <span><b>{l.code} Time</b> — {l.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Events list */}
        <div className="mt-4 space-y-2">
          <div className="text-sm font-bold text-muted-foreground mb-1">
            {events.length === 0 ? 'لا توجد أحداث في هذا اليوم' : `الأحداث (${events.length})`}
          </div>
          {events.map((ev, i) => {
            const meta = eventMeta(ev);
            const Icon = meta.Icon;
            return (
              <div
                key={`${ev.id || i}`}
                className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${meta.bg} ${meta.border} ${meta.text}`}
              >
                <div className="mt-0.5 flex-shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm leading-tight">{ev.title}</div>
                  {ev.description && (
                    <div className="text-xs opacity-80 mt-1 line-clamp-2">{ev.description}</div>
                  )}
                  {/* Type label so user always knows what kind it is */}
                  <div className="mt-1 text-[10px] opacity-70 font-semibold">
                    {isAr ? meta.arLabel : meta.enLabel}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
};
