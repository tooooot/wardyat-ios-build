import { L, DIR } from '@/i18n/L';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { widgetStatus, requestPinWidget } from '@/utils/shiftWidget';
import calendarShot from '@/assets/widgets/calendar.jpg';
import shiftShot from '@/assets/widgets/shift.jpg';

const KEY = 'petro-widget-sheet-v1';
const WEEK = 7 * 864e5;
type State = { opens?: number; later?: number; until?: number; done?: boolean };
const read = (): State => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const write = (v: State) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* اختياري */ } };
let counted = false;

/** الصفحة المنزلقة بصور الويدجت. أندرويد: نافذة النظام بضغطة، وiOS: خطوات مختصرة. */
export function WidgetSheet({ onLater, onDone }: { onLater: () => void; onDone: () => void }) {
  const platform = Capacitor.getPlatform();
  const [canPin, setCanPin] = useState(false);
  const [steps, setSteps] = useState(false);
  useEffect(() => { void widgetStatus().then((s) => setCanPin(s.canPin)); }, []);

  const add = async () => {
    if (platform === 'android' && canPin && await requestPinWidget()) { onLater(); return; }
    setSteps(true);
  };
  const how = platform === 'ios'
    ? [L("اضغط مطولاً على الشاشة الرئيسية"), L("اضغط + أعلى الشاشة"), L("ابحث عن «ورديات بترو» واختر الحجم")]
    : [L("اضغط مطولاً على مكان فارغ في الشاشة الرئيسية"), L("اختر «الأدوات»"), L("اسحب «ورديات بترو» إلى الشاشة")];

  return createPortal(
    <div className="fixed inset-x-0 bottom-0 z-[200] mx-auto max-w-md pointer-events-auto">
      <div data-testid="add-widget-card" dir={DIR} role="dialog" className="max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-border bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/30" />
        <div className="font-bold text-foreground">{L("ورديتك على شاشة جوالك")}</div>
        <div className="mt-1 text-xs text-muted-foreground">{L("بلا فتح التطبيق")}</div>
        {steps ? (
          <ol className="mt-3 space-y-2 text-start text-sm text-foreground">
            {how.map((t, i) => (
              <li key={t} className="flex items-center gap-2 rounded-xl bg-muted p-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>{t}
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-3 flex items-center gap-2">
            <img src={shiftShot} alt={L("ويدجت ورديتي")} className="w-1/2 rounded-xl border border-border" />
            <img src={calendarShot} alt={L("ويدجت التقويم")} className="w-1/2 rounded-xl border border-border" />
          </div>
        )}
        <button onClick={steps ? onDone : add} className="mt-3 w-full rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground">
          {steps ? L("تمام") : platform === 'android' && canPin ? L("أضف الآن") : L("كيف أضيفه؟")}
        </button>
        {!steps && <button onClick={onLater} className="mt-2 w-full rounded-xl bg-muted py-2.5 text-sm font-semibold text-foreground">{L("لاحقاً")}</button>}
      </div>
    </div>,
    document.body,
  );
}

/** زر ظاهر تحت التقويم لمن لم يضف ويدجت (أمر المالك 2026-12-05) */
export function WidgetButton() {
  const platform = Capacitor.getPlatform();
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (platform !== 'android' && platform !== 'ios') return;
    const check = () => { void widgetStatus().then((w) => setShow(!w.has)); };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [platform]);
  if (!show) return null;
  return (
    <>
      <button data-testid="get-widget" onClick={() => setOpen(true)} className="mx-auto flex shrink-0 items-center gap-2 rounded-full bg-primary px-5 py-2 text-xs font-bold text-primary-foreground">
        {L("📲 أضف ويدجت ورديتك")}
      </button>
      {open && <WidgetSheet onLater={() => setOpen(false)} onDone={() => setOpen(false)} />}
    </>
  );
}

/** تظهر من الفتحة الثالثة لمن لم يضف ويدجت، و«لاحقاً» مرتين كحد أقصى بينهما أسبوع. */
export function AddWidgetCard() {
  const platform = Capacitor.getPlatform();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (platform !== 'android' && platform !== 'ios') return;
    const s = read();
    if (!counted) { counted = true; s.opens = (s.opens || 0) + 1; write(s); }
    if (s.done || (s.opens || 0) < 3 || (s.later || 0) >= 2 || Date.now() < (s.until || 0)) return;
    let timer: number | undefined;
    let alive = true;
    void widgetStatus().then((w) => {
      if (!alive) return;
      if (w.has) { write({ ...read(), done: true }); return; }
      timer = window.setTimeout(() => setShow(true), 3000);
    });
    return () => { alive = false; window.clearTimeout(timer); };
  }, [platform]);

  if (!show) return null;
  const later = () => { const s = read(); write({ ...s, later: (s.later || 0) + 1, until: Date.now() + WEEK }); setShow(false); };
  const done = () => { write({ ...read(), done: true }); setShow(false); };
  return <WidgetSheet onLater={later} onDone={done} />;
}
