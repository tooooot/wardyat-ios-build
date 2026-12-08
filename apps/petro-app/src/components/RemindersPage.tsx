import { L } from '@/i18n/L';
import { NotificationSettings as NotificationSettingsType } from '@/types/notifications';
import { NotificationSettings } from '@/components/NotificationSettings';
import { Bell } from 'lucide-react';

interface RemindersPageProps {
  notificationSettings: NotificationSettingsType;
  onNotificationSettingsChange: (settings: NotificationSettingsType) => void;
}

export function RemindersPage({ notificationSettings, onNotificationSettingsChange }: RemindersPageProps) {
  return (
    <div className="flex-1 overflow-auto p-4 space-y-4">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
          <Bell className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground">{L("تنبيهات الدوام")}</h2>
          <p className="text-sm text-muted-foreground">{L("إدارة تذكيرات الورديات")}</p>
        </div>
      </div>
      
      <NotificationSettings
        settings={notificationSettings}
        onUpdate={onNotificationSettingsChange}
      />
    </div>
  );
}
