import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'net.wardyat.petro',
  appName: 'ورديات بترو',
  webDir: 'dist',
  ios: {
    contentInset: 'always',
    backgroundColor: '#ffffff',
    // Push (APNs, direct token via @capacitor/push-notifications) + social login (Apple/Google) + local reminders.
    includePlugins: ['@capgo/capacitor-social-login', '@capacitor/local-notifications', '@capacitor/push-notifications']
  },
  android: {
    // FCM push (football calls): google-services.json is in android/app; registration only happens
    // after a signed-in user opts in (useFootballPush), so nothing is requested at launch.
    includePlugins: ['@capgo/capacitor-social-login', '@capacitor/local-notifications', '@capacitor/push-notifications']
  }
};

export default config;
