package net.wardyat.dalleni;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** خدمة أمامية فارغة: شرط نظام أندرويد لتسجيل الشاشة، تُظهر إشعاراً دائماً طوال التسجيل لا يمكن إخفاؤه (شفافية إضافية فوق نافذة النظام). */
public class ScreenRecService extends Service {
  static final String CH = "screenrec";

  @Override
  public void onCreate() {
    super.onCreate();
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationChannel ch = new NotificationChannel(CH, "تسجيل الشاشة", NotificationManager.IMPORTANCE_LOW);
      ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
    }
    Notification n = new Notification.Builder(this, CH)
        .setContentTitle("تسجيل الشاشة جارٍ")
        .setContentText("اضغط «إيقاف ورفع» داخل التطبيق لإنهائه")
        .setSmallIcon(android.R.drawable.presence_video_online)
        .setOngoing(true)
        .build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(9301, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
    else startForeground(9301, n);
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) { return START_NOT_STICKY; }

  @Override
  public IBinder onBind(Intent intent) { return null; }
}
