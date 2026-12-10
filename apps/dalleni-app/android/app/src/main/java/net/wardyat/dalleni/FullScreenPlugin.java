package net.wardyat.dalleni;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** إذن الشاشة الكاملة لتنبيه الملاحقة (أندرويد 14+ لا يمنحه تلقائياً): status يعيد granted، وopen يفتح صفحة الإذن في الإعدادات */
@CapacitorPlugin(name = "FullScreen")
public class FullScreenPlugin extends Plugin {
  static boolean granted(Context ctx) {
    if (Build.VERSION.SDK_INT < 34) return true;
    NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
    return nm != null && nm.canUseFullScreenIntent();
  }

  @PluginMethod
  public void status(PluginCall call) {
    JSObject r = new JSObject();
    r.put("granted", granted(getContext()));
    call.resolve(r);
  }

  @PluginMethod
  public void open(PluginCall call) {
    try {
      Intent i = Build.VERSION.SDK_INT >= 34
          ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()))
          : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      getContext().startActivity(i);
      call.resolve();
    } catch (Exception e) {
      try {
        getContext().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        call.resolve();
      } catch (Exception e2) { call.reject("no-settings"); }
    }
  }
}
