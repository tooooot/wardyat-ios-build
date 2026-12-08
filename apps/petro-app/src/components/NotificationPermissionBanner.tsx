import { L } from '@/i18n/L';
import { useState, useEffect } from 'react';
import { Bell, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { requestNotificationPermission, getNotificationPermission } from '@/utils/notifications';

interface NotificationPermissionBannerProps {
  onPermissionGranted?: () => void;
}

export function NotificationPermissionBanner({ onPermissionGranted }: NotificationPermissionBannerProps) {
  const [show, setShow] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const permission = getNotificationPermission();
    const wasDismissed = localStorage.getItem('notification-banner-dismissed');
    
    if (permission === 'default' && !wasDismissed) {
      setShow(true);
    }
  }, []);

  const handleRequestPermission = async () => {
    const granted = await requestNotificationPermission();
    if (granted) {
      onPermissionGranted?.();
    }
    setShow(false);
  };

  const handleDismiss = () => {
    setDismissed(true);
    setShow(false);
    localStorage.setItem('notification-banner-dismissed', 'true');
  };

  if (!show || dismissed) return null;

  return (
    <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 animate-fade-in">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
          <Bell className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-foreground text-sm">{L("تفعيل الإشعارات")}</h3>
          <p className="text-xs text-muted-foreground mt-1">
            {L("فعّل الإشعارات لتصلك تذكيرات بمواعيد الدوام والأحداث المهمة")}
          </p>
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              onClick={handleRequestPermission}
              className="h-8 text-xs"
            >
              {L("تفعيل")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleDismiss}
              className="h-8 text-xs"
            >
              {L("لاحقاً")}
            </Button>
          </div>
        </div>
        <button
          onClick={handleDismiss}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
