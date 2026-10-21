package net.wardyat.dalleni;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * يعترض رسائل FCM: رسالة «طلب جديد» (data فقط، fs=1) تُعرض بشاشة كاملة كالمكالمة حتى والجوال مقفل،
 * وغيرها يمرّ إلى مكوّن Capacitor كالمعتاد. إن كان التطبيق مفتوحاً أمام المستخدم فلا شاشة كاملة (التنبيه داخل التطبيق يكفي).
 */
public class DalleniMessagingService extends MessagingService {
  static final String CHANNEL = "alert";

  @Override
  public void onMessageReceived(@NonNull RemoteMessage msg) {
    Map<String, String> d = msg.getData();
    if (!"1".equals(d.get("fs")) || MainActivity.visible) {
      super.onMessageReceived(msg);
      return;
    }
    String title = d.get("title") != null ? d.get("title") : "معلم";
    String body = d.get("body") != null ? d.get("body") : "";
    Intent i = new Intent(this, AlertActivity.class)
        .putExtra("title", title).putExtra("body", body).putExtra("id", d.get("id")).putExtra("type", d.get("type"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
    PendingIntent pi = PendingIntent.getActivity(this, 7, i, flags);
    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
      NotificationChannel ch = new NotificationChannel(CHANNEL, "تنبيه طلب جديد (شاشة كاملة)", NotificationManager.IMPORTANCE_HIGH);
      ch.enableVibration(true);
      ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
      nm.createNotificationChannel(ch);
    }
    NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
        .setSmallIcon(getApplicationInfo().icon)
        .setContentTitle(title).setContentText(body)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setAutoCancel(true)
        .setTimeoutAfter(45000)
        .setContentIntent(pi)
        .setFullScreenIntent(pi, true);
    nm.notify(7001, b.build());
  }
}
