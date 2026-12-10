package net.wardyat.dalleni;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

/** زر «post» داخل إشعار الملاحقة نفسه (حين لا تُمنح الشاشة الكاملة): ينفّذ ويُظهر رسالة الخادم */
public class ChaseActionReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context ctx, Intent i) {
    final PendingResult pr = goAsync();
    final Context app = ctx.getApplicationContext();
    new Thread(() -> {
      String msg = ChaseApi.act(i.getStringExtra("t"), i.getStringExtra("a"), i.getStringExtra("arg"));
      ((NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(7003);
      new Handler(Looper.getMainLooper()).post(() -> { Toast.makeText(app, msg, Toast.LENGTH_LONG).show(); pr.finish(); });
    }).start();
  }
}
