// Capacitor Push Notifications setup
// This file prepares the app for native push notifications

export interface PushRegistration {
  value: string; // FCM token or APNS token
}

export interface PushNotificationData {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

// Check if running in Capacitor native environment
export function isNativeApp(): boolean {
  return typeof window !== 'undefined' && 
    window.hasOwnProperty('Capacitor') && 
    (window as any).Capacitor?.isNativePlatform?.();
}

// Initialize push notifications for native apps
export async function initializePushNotifications(
  onRegistration?: (token: string) => void,
  onNotificationReceived?: (notification: PushNotificationData) => void,
  onNotificationAction?: (notification: PushNotificationData) => void
): Promise<boolean> {
  if (!isNativeApp()) {
    console.log('Not running in native app, using web notifications instead');
    return false;
  }

  try {
    // Dynamic import to avoid errors on web
    const { PushNotifications } = await import('@capacitor/push-notifications');

    // Request permission
    const permission = await PushNotifications.requestPermissions();
    
    if (permission.receive !== 'granted') {
      console.log('Push notification permission not granted');
      return false;
    }

    // Register for push notifications
    await PushNotifications.register();

    // Listen for registration success
    PushNotifications.addListener('registration', (token) => {
      console.log('Push registration success, token:', token.value);
      onRegistration?.(token.value);
    });

    // Listen for registration errors
    PushNotifications.addListener('registrationError', (error) => {
      console.error('Push registration error:', error);
    });

    // Listen for notifications received while app is in foreground
    PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('Push notification received:', notification);
      onNotificationReceived?.({
        title: notification.title || '',
        body: notification.body || '',
        data: notification.data,
      });
    });

    // Listen for notification action (when user taps on notification)
    PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      console.log('Push notification action:', action);
      onNotificationAction?.({
        title: action.notification.title || '',
        body: action.notification.body || '',
        data: action.notification.data,
      });
    });

    return true;
  } catch (error) {
    console.error('Error initializing push notifications:', error);
    return false;
  }
}

// Get the current delivery status of notifications
export async function getDeliveredNotifications(): Promise<any[]> {
  if (!isNativeApp()) return [];

  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const { notifications } = await PushNotifications.getDeliveredNotifications();
    return notifications;
  } catch {
    return [];
  }
}

// Remove all delivered notifications
export async function removeAllDeliveredNotifications(): Promise<void> {
  if (!isNativeApp()) return;

  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    await PushNotifications.removeAllDeliveredNotifications();
  } catch (error) {
    console.error('Error removing notifications:', error);
  }
}
