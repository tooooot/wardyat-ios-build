import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/use-toast';
import { ReminderSettings } from '@/utils/overtimeReminder';
import { reminderSupported, requestReminderPermission } from '@/utils/overtimeReminderNative';

interface Props {
  settings: ReminderSettings;
  onChange: (patch: Partial<ReminderSettings>) => void;
}

const ROWS: { key: keyof ReminderSettings['times']; label: string; hint: string }[] = [
  { key: 'morning', label: 'بعد الوردية الصباحية', hint: 'في نفس اليوم' },
  { key: 'afternoon', label: 'بعد وردية العصر', hint: 'في نفس اليوم' },
  { key: 'night', label: 'بعد الوردية الليلية', hint: 'صباح اليوم التالي' },
];

/** تذكير يومي بتسجيل العمل الإضافي — متوقف افتراضياً، ويظهر على الجوال فقط */
export function OvertimeReminderSettings({ settings, onChange }: Props) {
  if (!reminderSupported()) return null;

  const toggle = async (on: boolean) => {
    if (!on) { onChange({ enabled: false }); return; }
    if (await requestReminderPermission()) {
      onChange({ enabled: true });
    } else {
      toast({ title: 'الإشعارات غير مفعّلة', description: 'فعّلها لهذا التطبيق من إعدادات الجهاز ثم أعد المحاولة.' });
    }
  };

  return (
    <div className="space-y-3" data-testid="reminder-settings">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-foreground">تذكير العمل الإضافي</h3>
          <p className="text-xs text-muted-foreground">
            إشعار هادئ بعد نهاية كل وردية يسألك: هل اشتغلت عملاً إضافياً؟ ولا يظهر في اليوم الذي سجّلته فيه.
          </p>
        </div>
        <Switch aria-label="تفعيل تذكير العمل الإضافي" checked={settings.enabled} onCheckedChange={toggle} />
      </div>
      {settings.enabled && (
        <div className="rounded-xl border border-border bg-card p-3 space-y-3">
          {ROWS.map((r) => (
            <div key={r.key} className="flex items-center gap-3">
              <div className="flex-1">
                <div className="text-sm font-semibold">{r.label}</div>
                <div className="text-[11px] text-muted-foreground">{r.hint}</div>
              </div>
              <Input
                aria-label={`وقت التذكير ${r.label}`}
                type="time"
                className="w-28"
                value={settings.times[r.key]}
                onChange={(e) => e.target.value && onChange({ times: { ...settings.times, [r.key]: e.target.value } })}
              />
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">اضبط الأوقات على ما يناسب نهاية ورديتك الفعلية.</p>
        </div>
      )}
    </div>
  );
}
