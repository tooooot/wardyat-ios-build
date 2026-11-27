import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { widgetStatus, requestPinWidget } from '@/utils/shiftWidget';

const KEY = 'petro-widget-card-v1';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const write = (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* اختياري */ } };

/** بطاقة «ضع التقويم على شاشتك»: أندرويد يعرض نافذة النظام بضغطة، وiOS خطوات مختصرة. تختفي عند الإضافة أو الإغلاق. */
export function AddWidgetCard() {
  const platform = Capacitor.getPlatform();
  const [show, setShow] = useState(false);
  const [canPin, setCanPin] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if (platform !== 'android' && platform !== 'ios') return;
    if (read()) return;
    void widgetStatus().then((s) => {
      if (s.has) { write('done'); return; }
      setCanPin(s.canPin);
      setShow(true);
    });
  }, [platform]);

  if (!show) return null;
  const close = () => { write('closed'); setShow(false); };
  const add = async () => {
    if (platform === 'android' && canPin && await requestPinWidget()) { write('asked'); setShow(false); return; }
    setSteps(true);
  };
  const how = platform === 'ios'
    ? 'اضغط مطولاً على الشاشة الرئيسية ثم زر + ثم ابحث عن «ورديات بترو» واختر الحجم.'
    : 'اضغط مطولاً على مكان فارغ في الشاشة الرئيسية ثم «الأدوات» ثم «ورديات بترو».';

  return (
    <div data-testid="add-widget-card" className="rounded-2xl border border-primary/30 bg-primary/5 p-3 text-sm">
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <div className="font-bold text-foreground">ضع التقويم على شاشتك</div>
          <div className="mt-0.5 text-xs text-muted-foreground">وردية اليوم والتاريخ الهجري وكم باقي للراتب، بلا فتح التطبيق.</div>
        </div>
        <button onClick={close} aria-label="إغلاق" className="px-1 text-lg leading-none text-muted-foreground">×</button>
      </div>
      {steps ? (
        <div className="mt-2 text-xs leading-relaxed text-foreground/80">{how}
          <button onClick={close} className="mt-2 block rounded-full bg-primary px-4 py-1.5 font-semibold text-primary-foreground">تمام</button>
        </div>
      ) : (
        <button onClick={add} className="mt-2 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">
          {platform === 'android' && canPin ? 'أضف الآن' : 'كيف أضيفه؟'}
        </button>
      )}
    </div>
  );
}
