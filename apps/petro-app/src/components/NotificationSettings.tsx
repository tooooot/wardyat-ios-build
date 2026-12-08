import { L } from '@/i18n/L';
import { useState, useEffect } from 'react';
import { Bell, BellOff, Clock, Calendar } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { NotificationSettings as NotificationSettingsType, ReminderTime, REMINDER_OPTIONS } from '@/types/notifications';
import { requestNotificationPermission, getNotificationPermission } from '@/utils/notifications';
import { toast } from '@/hooks/use-toast';

interface NotificationSettingsProps {
  settings: NotificationSettingsType;
  onUpdate: (settings: NotificationSettingsType) => void;
}

export function NotificationSettings({ settings, onUpdate }: NotificationSettingsProps) {
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>('default');

  useEffect(() => {
    setPermissionState(getNotificationPermission());
  }, []);

  const handleEnableToggle = async (enabled: boolean) => {
    if (enabled) {
      const granted = await requestNotificationPermission();
      if (granted) {
        onUpdate({ ...settings, enabled: true });
        setPermissionState('granted');
        toast({
          title: L("تم تفعيل التنبيهات"),
          description: L("ستصلك تنبيهات قبل الدوام"),
        });
      } else {
        toast({
          title: L("لم يتم التفعيل"),
          description: L("يرجى السماح بالإشعارات من إعدادات الجهاز"),
          variant: 'destructive',
        });
      }
    } else {
      onUpdate({ ...settings, enabled: false });
    }
  };

  const handleReminderTimeChange = (value: ReminderTime) => {
    onUpdate({ ...settings, beforeShiftHours: value });
  };

  const handleLastOffDayToggle = (enabled: boolean) => {
    onUpdate({ ...settings, lastOffDayReminder: enabled });
  };

  if (permissionState === 'unsupported') {
    return (
      <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20">
        <div className="flex items-center gap-3">
          <BellOff className="w-5 h-5 text-destructive" />
          <p className="text-sm text-destructive">{L("متصفحك لا يدعم الإشعارات")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Enable Notifications */}
      <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border border-border">
        <div className="flex items-center gap-3">
          {settings.enabled ? (
            <Bell className="w-5 h-5 text-primary" />
          ) : (
            <BellOff className="w-5 h-5 text-muted-foreground" />
          )}
          <div>
            <p className="font-medium text-foreground">{L("تفعيل التنبيهات")}</p>
            <p className="text-sm text-muted-foreground">
              {settings.enabled ? L("التنبيهات مفعلة") : L("التنبيهات معطلة")}
            </p>
          </div>
        </div>
        <Switch
          checked={settings.enabled}
          onCheckedChange={handleEnableToggle}
        />
      </div>

      {settings.enabled && (
        <>
          {/* Before Shift Reminder */}
          <div className="p-4 rounded-xl bg-secondary/50 border border-border space-y-3">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-primary" />
              <Label className="font-medium text-foreground">{L("تنبيه قبل الدوام")}</Label>
            </div>
            <Select
              value={settings.beforeShiftHours}
              onValueChange={handleReminderTimeChange}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={L("اختر الوقت")} />
              </SelectTrigger>
              <SelectContent>
                {REMINDER_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Last Off Day Reminder */}
          <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border border-border">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-foreground">{L("تنبيه آخر يوم إجازة")}</p>
                <p className="text-sm text-muted-foreground">
                  {L("تنبيهك مساءً أن غداً دوام")}
                </p>
              </div>
            </div>
            <Switch
              checked={settings.lastOffDayReminder}
              onCheckedChange={handleLastOffDayToggle}
            />
          </div>
        </>
      )}
    </div>
  );
}
