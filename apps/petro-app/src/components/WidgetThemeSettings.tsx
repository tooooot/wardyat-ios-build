import { L } from '@/i18n/L';
import { useState } from 'react';
import { isWidgetPlatform, WIDGET_THEMES, getWidgetTheme, setWidgetTheme, type WidgetThemeId } from '@/utils/shiftWidget';
import { WidgetSheet } from '@/components/AddWidgetCard';

/** اختيار ثيم ويدجت الشاشة الرئيسية (أندرويد) — اختياري ويبقى على الجهاز */
export function WidgetThemeSettings() {
  const [theme, setTheme] = useState<WidgetThemeId>(getWidgetTheme);
  const [open, setOpen] = useState(false);
  if (!isWidgetPlatform()) return null;
  const pick = (id: WidgetThemeId) => { setTheme(id); void setWidgetTheme(id); };
  return (
    <div data-testid="widget-theme" className="space-y-3">
      <h3 className="text-lg font-semibold text-foreground">{L("ألوان الأداة")}</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">
        {L("أضف الأداة من شاشة جوالك الرئيسية (ضغط مطوّل على الشاشة الرئيسية ← الأدوات ← ورديات بترو): ورديتي، وشريط الوردية (أندرويد)، وتقويم الورديات. اختر ألوانها هنا.")}
      </p>
      <button onClick={() => setOpen(true)} className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">{L("أضف الويدجت")}</button>
      {open && <WidgetSheet onLater={() => setOpen(false)} onDone={() => setOpen(false)} />}
      <div className="grid grid-cols-5 gap-2">
        {WIDGET_THEMES.map((t) => (
          <button key={t.id} onClick={() => pick(t.id)} aria-pressed={theme === t.id}
            className={`rounded-xl border-2 p-1.5 text-[11px] ${theme === t.id ? 'border-primary' : 'border-border'}`}>
            <div className="h-9 rounded-lg mb-1 flex items-end justify-center pb-1" style={{ background: t.bg }}>
              <div className="h-1.5 w-8 rounded-full" style={{ background: t.accent }} />
            </div>
            {t.name}
          </button>
        ))}
      </div>
    </div>
  );
}
