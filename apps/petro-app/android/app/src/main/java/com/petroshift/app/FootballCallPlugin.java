package com.petroshift.app;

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

/** جسر الواجهة ← النظام لنداء الكورة: استلام الإجراء المعلّق، وحالة إذن الشاشة الكاملة. */
@CapacitorPlugin(name = "FootballCall")
public class FootballCallPlugin extends Plugin {
    @PluginMethod
    public void consume(PluginCall call) {
        JSObject r = new JSObject();
        String[] p = FootballCallState.consume();
        r.put("pending", p != null);
        if (p != null) {
            if (p[0] != null) r.put("gatheringId", p[0]);
            if (p[1] != null) r.put("fieldId", p[1]);
            r.put("action", p[2]);
        }
        call.resolve(r);
    }

    /** أندرويد 14+ قد لا يمنح الشاشة الكاملة تلقائياً؛ نعرف هل هي مسموحة الآن */
    @PluginMethod
    public void status(PluginCall call) {
        Context ctx = getContext();
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            allowed = nm != null && nm.canUseFullScreenIntent();
        }
        JSObject r = new JSObject();
        r.put("fullScreenAllowed", allowed);
        r.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(r);
    }

    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        Context ctx = getContext();
        Intent i = Build.VERSION.SDK_INT >= 34
                ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + ctx.getPackageName()))
                : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { ctx.startActivity(i); call.resolve(); } catch (Exception e) { call.reject("settings unavailable"); }
    }
}
