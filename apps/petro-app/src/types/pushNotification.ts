export interface PushNotification {
  id: string;
  title: string;
  body: string;
  date: string;
  read: boolean;
  type: 'shift' | 'event' | 'salary' | 'general';
}

export interface NotificationHistoryState {
  notifications: PushNotification[];
  unreadCount: number;
}

export const DEFAULT_NOTIFICATION_HISTORY: NotificationHistoryState = {
  notifications: [],
  unreadCount: 0,
};
