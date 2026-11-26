package net.wardyat.thabat;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "CoachAlarm")
public class CoachAlarmPlugin extends Plugin {
    static boolean foreground;
    @Override protected void handleOnResume() { foreground = true; }
    @Override protected void handleOnPause() { foreground = false; }

    @PluginMethod
    public void set(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        Context c = getContext();
        Alarms.put(c, "list", items);
        Alarms.put(c, "done", new JSONObject());   // القائمة الجديدة لا تحوي ما أُنجز
        if (items.length() == 0) { Alarms.put(c, "snoozed", new JSONObject()); Alarms.put(c, "quiet", new JSONObject()); }
        // تأجيل لمهمة أُنجزت (لم تعد في القائمة) يُحذف
        java.util.Set<String> keys = new java.util.HashSet<>(); keys.add("test|test");
        for (int n = 0; n < items.length(); n++) { JSONObject i = items.optJSONObject(n); if (i != null) keys.add(Alarms.key(i)); }
        JSONObject snoozed = Alarms.obj(c, "snoozed"); java.util.List<String> gone = new java.util.ArrayList<>();
        for (java.util.Iterator<String> it = snoozed.keys(); it.hasNext(); ) { String k = it.next(); if (!keys.contains(k)) gone.add(k); }
        for (String k : gone) snoozed.remove(k);
        Alarms.put(c, "snoozed", snoozed);
        Alarms.scheduleNext(c);
        call.resolve();
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject r = new JSObject();
        try { r.put("actions", Alarms.arr(getContext(), "actions")); } catch (Exception ignored) { }
        Alarms.put(getContext(), "actions", new org.json.JSONArray());
        call.resolve(r);
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext(); JSObject r = new JSObject();
        r.put("overlay", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c));
        r.put("fullScreen", Build.VERSION.SDK_INT < 34 || ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).canUseFullScreenIntent());
        r.put("exact", Build.VERSION.SDK_INT < 31 || ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).canScheduleExactAlarms());
        r.put("notifications", NotificationManagerCompat.from(c).areNotificationsEnabled());
        call.resolve(r);
    }

    @PluginMethod
    public void open(PluginCall call) {
        String w = call.getString("which", "app"); Uri pkg = Uri.parse("package:" + getContext().getPackageName());
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg);
        if ("overlay".equals(w) && Build.VERSION.SDK_INT >= 23) i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg);
        else if ("fullScreen".equals(w) && Build.VERSION.SDK_INT >= 34) i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg);
        try { getContext().startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { call.reject("settings"); return; }
        call.resolve();
    }

    @PluginMethod
    public void test(PluginCall call) {
        try {
            Alarms.snooze(getContext(), new JSONObject().put("kind", "prayer").put("date", "test").put("prayer", "test").put("title", "تجربة المنبّه").put("body", "هكذا ألاحقك. اختر أي زر لإيقافه."), 0);
            JSONObject s = Alarms.obj(getContext(), "snoozed"); s.getJSONObject("test|test").put("at", System.currentTimeMillis() + 10000); Alarms.put(getContext(), "snoozed", s);
            Alarms.scheduleNext(getContext());
        } catch (Exception e) { call.reject("test"); return; }
        call.resolve();
    }
}
