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
 * يعترض رسائل FCM: رسالة «طلب جديد» (data فقط، fs=1) تُعرض بشاشة كاملة كالمكالمة بصوت واهتزاز حتى والجوال مقفل،
 * ورسالة «تابع تسجيلك» (fs=2) تُعرض بشاشة كاملة أيضاً لكن بلا صوت ولا اهتزاز، وغيرها يمرّ إلى مكوّن Capacitor كالمعتاد.
 * إن كان التطبيق مفتوحاً أمام المستخدم فلا شاشة كاملة (التنبيه داخل التطبيق يكفي).
 */
public class DalleniMessagingService extends MessagingService {
  static final String CHANNEL = "alert";
  static final String CHANNEL_SILENT = "alert_silent";

  @Override
  public void onMessageReceived(@NonNull RemoteMessage msg) {
    Map<String, String> d = msg.getData();
    boolean loud = "1".equals(d.get("fs")), silent = "2".equals(d.get("fs"));
    if ((!loud && !silent) || MainActivity.visible) {
      super.onMessageReceived(msg);
      return;
    }
    String title = d.get("title") != null ? d.get("title") : "معلم";
    String body = d.get("body") != null ? d.get("body") : "";
    boolean chase = "chase".equals(d.get("type"));
    Intent i = new Intent(this, AlertActivity.class)
        .putExtra("title", title).putExtra("body", body).putExtra("id", d.get("id")).putExtra("type", d.get("type")).putExtra("silent", silent)
        .putExtra("t", d.get("t")).putExtra("btns", d.get("btns"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
    PendingIntent pi = PendingIntent.getActivity(this, chase ? 9 : silent ? 8 : 7, i, flags);
    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    String channel = silent ? CHANNEL_SILENT : CHANNEL;
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(channel) == null) {
      NotificationChannel ch = new NotificationChannel(channel, silent ? "تابع تسجيلك (شاشة كاملة بلا صوت)" : "تنبيه طلب جديد (شاشة كاملة)", NotificationManager.IMPORTANCE_HIGH);
      ch.enableVibration(!silent);
      if (silent) ch.setSound(null, null);
      ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
      nm.createNotificationChannel(ch);
    }
    NotificationCompat.Builder b = new NotificationCompat.Builder(this, channel)
        .setSmallIcon(getApplicationInfo().icon)
        .setContentTitle(title).setContentText(body)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setAutoCancel(true)
        .setTimeoutAfter(45000)
        .setContentIntent(pi)
        .setFullScreenIntent(pi, true);
    if (silent) b.setSilent(true);
    // الملاحقة: أزرار الخادم داخل الإشعار نفسه (تعمل حتى إن لم تُمنح الشاشة الكاملة فظهر منبثقاً)، ولا تختفي بعد 45 ثانية
    if (chase) {
      b.setTimeoutAfter(10 * 60000);
      try {
        org.json.JSONArray arr = new org.json.JSONArray(d.get("btns") != null ? d.get("btns") : "[]");
        int n = 0;
        for (int k = 0; k < arr.length() && n < 3; k++) {
          org.json.JSONObject x = arr.getJSONObject(k);
          String kind = x.optString("kind");
          PendingIntent ap;
          if ("post".equals(kind)) {
            Intent r = new Intent(this, ChaseActionReceiver.class).putExtra("t", d.get("t")).putExtra("a", x.optString("id")).putExtra("arg", x.optString("arg"));
            ap = PendingIntent.getBroadcast(this, 100 + k, r, flags);
          } else if ("tel".equals(kind)) {
            ap = PendingIntent.getActivity(this, 100 + k, new Intent(Intent.ACTION_DIAL, android.net.Uri.parse("tel:+" + x.optString("phone"))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags);
          } else continue;
          b.addAction(0, x.optString("label"), ap); n++;
        }
      } catch (Exception ignored) {}
    }
    nm.notify(chase ? 7003 : silent ? 7002 : 7001, b.build());
  }
}
