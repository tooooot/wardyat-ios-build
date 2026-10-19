import { supabase } from "@/integrations/supabase/client";

// Get device ID from localStorage or generate new one
function getDeviceId(): string {
  let deviceId = localStorage.getItem('petroshift_device_id');
  if (!deviceId) {
    deviceId = 'device_' + crypto.randomUUID();
    localStorage.setItem('petroshift_device_id', deviceId);
  }
  return deviceId;
}

// Convert URL-safe base64 to ArrayBuffer (for Web Push API compatibility)
function urlBase64ToArrayBuffer(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return buffer;
}

// Check if push notifications are supported
export function isPushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window;
}

// Check if notifications are permitted
export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

// Request notification permission
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) {
    console.log('Notifications not supported');
    return 'denied';
  }
  
  const permission = await Notification.requestPermission();
  console.log('Notification permission:', permission);
  return permission;
}

// Register service worker
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) {
    console.log('Service Worker not supported');
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/'
    });
    console.log('Service Worker registered:', registration);
    return registration;
  } catch (error) {
    console.error('Service Worker registration failed:', error);
    return null;
  }
}

// Subscribe to push notifications
export async function subscribeToPush(
  shiftGroup: string,
  playerName: string = 'لاعب',
  vapidPublicKey: string
): Promise<boolean> {
  if (!isPushSupported()) {
    console.log('Push notifications not supported');
    return false;
  }

  try {
    // Request permission
    const permission = await requestNotificationPermission();
    if (permission !== 'granted') {
      console.log('Notification permission denied');
      return false;
    }

    // Register service worker
    const registration = await registerServiceWorker();
    if (!registration) {
      console.log('Service Worker registration failed');
      return false;
    }

    // Wait for service worker to be ready
    await navigator.serviceWorker.ready;

    // Subscribe to push
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToArrayBuffer(vapidPublicKey)
    });

    console.log('Push subscription:', subscription);

    // Extract subscription data
    const subscriptionData = subscription.toJSON();
    const deviceId = getDeviceId();

    // Save to database
    const { error } = await supabase
      .from('push_subscriptions')
      .upsert({
        device_id: deviceId,
        subscription_type: 'web_push',
        endpoint: subscriptionData.endpoint,
        p256dh: subscriptionData.keys?.p256dh,
        auth: subscriptionData.keys?.auth,
        shift_group: shiftGroup,
        player_name: playerName,
        is_active: true,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'device_id,subscription_type'
      });

    if (error) {
      console.error('Error saving push subscription:', error);
      return false;
    }

    console.log('Push subscription saved successfully');
    return true;

  } catch (error) {
    console.error('Error subscribing to push:', error);
    return false;
  }
}

// Unsubscribe from push notifications
export async function unsubscribeFromPush(): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    
    if (subscription) {
      await subscription.unsubscribe();
    }

    const deviceId = getDeviceId();
    
    // Deactivate in database
    await supabase
      .from('push_subscriptions')
      .update({ is_active: false })
      .eq('device_id', deviceId)
      .eq('subscription_type', 'web_push');

    console.log('Unsubscribed from push notifications');
    return true;

  } catch (error) {
    console.error('Error unsubscribing from push:', error);
    return false;
  }
}

// Check if currently subscribed
export async function isSubscribedToPush(): Promise<boolean> {
  try {
    if (!isPushSupported()) return false;

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    
    return subscription !== null;
  } catch (error) {
    console.error('Error checking push subscription:', error);
    return false;
  }
}

// Get current subscription info from database
export async function getCurrentSubscription(): Promise<{
  subscribed: boolean;
  shiftGroup?: string;
  playerName?: string;
}> {
  try {
    const deviceId = getDeviceId();
    
    const { data, error } = await supabase
      .from('push_subscriptions')
      .select('shift_group, player_name, is_active')
      .eq('device_id', deviceId)
      .eq('subscription_type', 'web_push')
      .single();

    if (error || !data || !data.is_active) {
      return { subscribed: false };
    }

    return {
      subscribed: true,
      shiftGroup: data.shift_group || undefined,
      playerName: data.player_name || undefined
    };
  } catch (error) {
    console.error('Error getting current subscription:', error);
    return { subscribed: false };
  }
}

// Get device ID (public accessor)
export function getDeviceIdPublic(): string {
  return getDeviceId();
}

// Copy device ID to clipboard
export async function copyDeviceIdToClipboard(): Promise<boolean> {
  try {
    const deviceId = getDeviceId();
    await navigator.clipboard.writeText(deviceId);
    return true;
  } catch (error) {
    console.error('Failed to copy device ID:', error);
    return false;
  }
}
