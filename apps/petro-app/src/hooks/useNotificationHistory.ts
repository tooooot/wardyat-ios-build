import { useState, useEffect } from 'react';
import { PushNotification, NotificationHistoryState, DEFAULT_NOTIFICATION_HISTORY } from '@/types/pushNotification';

const STORAGE_KEY = 'notification-history';

export function useNotificationHistory() {
  const [state, setState] = useState<NotificationHistoryState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_NOTIFICATION_HISTORY;
    } catch {
      return DEFAULT_NOTIFICATION_HISTORY;
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const addNotification = (notification: Omit<PushNotification, 'id' | 'date' | 'read'>) => {
    const newNotification: PushNotification = {
      ...notification,
      id: Date.now().toString(),
      date: new Date().toISOString(),
      read: false,
    };

    setState(prev => ({
      notifications: [newNotification, ...prev.notifications].slice(0, 50), // Keep last 50
      unreadCount: prev.unreadCount + 1,
    }));
  };

  const markAsRead = (id: string) => {
    setState(prev => {
      const notification = prev.notifications.find(n => n.id === id);
      if (!notification || notification.read) return prev;

      return {
        notifications: prev.notifications.map(n =>
          n.id === id ? { ...n, read: true } : n
        ),
        unreadCount: Math.max(0, prev.unreadCount - 1),
      };
    });
  };

  const markAllAsRead = () => {
    setState(prev => ({
      notifications: prev.notifications.map(n => ({ ...n, read: true })),
      unreadCount: 0,
    }));
  };

  const clearAll = () => {
    setState(DEFAULT_NOTIFICATION_HISTORY);
  };

  return {
    notifications: state.notifications,
    unreadCount: state.unreadCount,
    addNotification,
    markAsRead,
    markAllAsRead,
    clearAll,
  };
}
