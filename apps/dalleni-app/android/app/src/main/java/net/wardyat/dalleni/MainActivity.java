package net.wardyat.dalleni;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  /** المستخدم يرى التطبيق الآن: لا شاشة كاملة حينها */
  static volatile boolean visible = false;

  @Override
  public void onStart() { super.onStart(); visible = true; }

  @Override
  public void onStop() { visible = false; super.onStop(); }

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    registerPlugin(ContactPickerPlugin.class);
    registerPlugin(GoogleSignInPlugin.class);
    registerPlugin(WaSharePlugin.class);
    registerPlugin(InstallReferrerPlugin.class);
    registerPlugin(FullScreenPlugin.class);
    registerPlugin(ScreenRecordPlugin.class);
    super.onCreate(savedInstanceState);
    // قناة «عاجل»: أهمية قصوى ليظهر الإشعار منبثقاً فوق التطبيقات بصوت واهتزاز، ولا تعتمد على وصول الجسر
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationChannel ch = new NotificationChannel("urgent", "طلبات وتنبيهات عاجلة", NotificationManager.IMPORTANCE_HIGH);
      ch.setDescription("طلب جديد، عرض، قبول، رسائل");
      ch.enableVibration(true);
      ch.setVibrationPattern(new long[] {0, 300, 150, 300});
      ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
      ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
          new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
      getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }
  }
}
