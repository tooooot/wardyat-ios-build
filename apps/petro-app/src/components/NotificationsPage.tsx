import { L, dfLocale } from '@/i18n/L';
import { Bell, BellOff, Check, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PushNotification } from '@/types/pushNotification';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';

interface NotificationsPageProps {
  notifications: PushNotification[];
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
}

const getNotificationIcon = (type: PushNotification['type']) => {
  switch (type) {
    case 'shift':
      return '⏰';
    case 'event':
      return '📅';
    case 'salary':
      return '💰';
    default:
      return '🔔';
  }
};

export function NotificationsPage({
  notifications,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
}: NotificationsPageProps) {
  const hasUnread = notifications.some(n => !n.read);

  return (
    <div className="flex flex-col h-full">
      {/* Header Actions */}
      <div className="flex-shrink-0 flex items-center justify-between px-4 py-3 border-b border-border">
        <h2 className="font-semibold text-foreground">{L("الإشعارات")}</h2>
        <div className="flex gap-2">
          {hasUnread && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onMarkAllAsRead}
              className="h-8 text-xs gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              {L("قراءة الكل")}
            </Button>
          )}
          {notifications.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onClearAll}
              className="h-8 text-xs gap-1 text-destructive hover:text-destructive"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {L("مسح")}
            </Button>
          )}
        </div>
      </div>

      {/* Notifications List */}
      <div className="flex-1 overflow-auto">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
              <BellOff className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="font-medium text-foreground">{L("لا توجد إشعارات")}</h3>
            <p className="text-sm text-muted-foreground mt-1">
              {L("ستظهر هنا الإشعارات عند وصولها")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {notifications.map((notification) => (
              <button
                key={notification.id}
                onClick={() => onMarkAsRead(notification.id)}
                className={cn(
                  'w-full text-start p-4 hover:bg-muted/50 transition-colors',
                  !notification.read && 'bg-primary/5'
                )}
              >
                <div className="flex items-start gap-3">
                  <span className="text-xl">{getNotificationIcon(notification.type)}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className={cn(
                        'text-sm',
                        notification.read ? 'font-normal' : 'font-semibold'
                      )}>
                        {notification.title}
                      </h4>
                      {!notification.read && (
                        <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                      {notification.body}
                    </p>
                    <p className="text-[10px] text-muted-foreground/70 mt-1">
                      {formatDistanceToNow(parseISO(notification.date), {
                        addSuffix: true,
                        locale: dfLocale,
                      })}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
