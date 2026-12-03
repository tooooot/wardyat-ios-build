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
    private int started;   // load() يسبق onStart، فتُحسب الشاشة الأولى عند بدئها

    /** نعدّ شاشات التطبيق كلها (ومنها قارئ انطلاقة الأصلي) عدا شاشة المنبّه */
    @Override
    public void load() {
        getActivity().getApplication().registerActivityLifecycleCallbacks(new android.app.Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityStarted(android.app.Activity a) { if (a instanceof AlarmActivity) return; if (started++ == 0) foreground = true; }
            @Override public void onActivityStopped(android.app.Activity a) { if (a instanceof AlarmActivity || a.isChangingConfigurations()) return; if (--started <= 0) { started = 0; foreground = false; } }
            @Override public void onActivityCreated(android.app.Activity a, android.os.Bundle b) { }
            @Override public void onActivityResumed(android.app.Activity a) { }
            @Override public void onActivityPaused(android.app.Activity a) { }
            @Override public void onActivitySaveInstanceState(android.app.Activity a, android.os.Bundle b) { }
            @Override public void onActivityDestroyed(android.app.Activity a) { }
        });
    }

    /** الشاشة تبقى مضاءة ما دام الدرس مفتوحاً */
    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> { if (on) getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        call.resolve();
    }

    @PluginMethod
    public void takeStart(PluginCall call) {
        JSObject r = new JSObject(); r.put("start", Alarms.sp(getContext()).getBoolean("start", false));
        Alarms.sp(getContext()).edit().putBoolean("start", false).commit();
        call.resolve(r);
    }

    /** items = المواعيد القادمة، done = الصلوات المسجلة، tasks = الباقي من المهام لكل يوم */
    @PluginMethod
    public void set(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        Context c = getContext();
        try {
            JSONObject done = call.getObject("done", new JSObject());
            org.json.JSONArray acts = Alarms.arr(c, "actions");   // ما سُجّل من شاشة المنبّه ولم يصل التطبيق بعد
            for (int n = 0; n < acts.length(); n++) { JSONObject a = acts.optJSONObject(n); if (a != null) done.put(a.optString("date") + "|" + a.optString("prayer"), a.optString("where")); }
            Alarms.put(c, "done", done);
        } catch (Exception ignored) { }
        Alarms.put(c, "tasks", call.getObject("tasks", new JSObject()));
        Alarms.put(c, "list", items);
        Alarms.put(c, "adhans", call.getArray("adhans", new JSArray()));
        Alarms.sp(c).edit().putString("url", call.getString("url", "")).putString("session", call.getString("session", "")).commit();
        // تأجيل لموعد لم يعد مطلوباً (أُنجز أو أُوقف المدرّب) يُحذف
        java.util.Set<String> keys = new java.util.HashSet<>();
        for (int n = 0; n < items.length(); n++) { JSONObject i = items.optJSONObject(n); if (i != null) keys.add(Alarms.key(i)); }
        JSONObject snoozed = Alarms.obj(c, "snoozed"); java.util.List<String> gone = new java.util.ArrayList<>();
        String paused = call.getString("paused", "");
        for (java.util.Iterator<String> it = snoozed.keys(); it.hasNext(); ) {
            String k = it.next(); JSONObject i = snoozed.optJSONObject(k);
            // المؤجَّل وقتُ أصله مضى فلا يظهر في القائمة الجديدة: نحذفه فقط إن لم يعد له داعٍ
            if (i == null || i.optString("date").equals(paused) || !Alarms.needed(c, i)) gone.add(k);
        }
        for (String k : gone) snoozed.remove(k);
        Alarms.put(c, "snoozed", snoozed);
        Alarms.scheduleNext(c);
        Alarms.sync(c);
        call.resolve();
    }

    /** أُنجزت مهمة داخل صفحة الدرس */
    @PluginMethod
    public void done(PluginCall call) {
        Alarms.doneTask(getContext(), call.getString("task", ""));
        call.resolve();
    }

    /** تجربة المنبّه بعد ١٠ ثوانٍ، ليتأكد بنفسه بعد كل تثبيت */
    @PluginMethod
    public void test(PluginCall call) {
        try {
            JSONObject i = new JSONObject().put("kind", "adhan").put("date", "test").put("prayer", "test").put("name", "التجربة").put("title", "تجربة المنبّه").put("body", "هكذا يظهر عند الأذان").put("at", System.currentTimeMillis() + 10000);
            JSONObject s = Alarms.obj(getContext(), "snoozed"); s.put(Alarms.key(i), i); Alarms.put(getContext(), "snoozed", s);
            Alarms.event(getContext(), "test");
            Alarms.scheduleNext(getContext());
        } catch (Exception e) { call.reject("test"); return; }
        call.resolve();
    }

    @PluginMethod
    public void log(PluginCall call) {
        JSObject r = new JSObject();
        try { r.put("entries", Alarms.arr(getContext(), "log")); } catch (Exception ignored) { }
        call.resolve(r);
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
        r.put("battery", Build.VERSION.SDK_INT < 23 || ((android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName()));
        try { r.put("version", c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName); } catch (Exception ignored) { }
        long now = System.currentTimeMillis(), next = 0; int count = 0; org.json.JSONArray list = Alarms.arr(c, "list");
        for (int n = 0; n < list.length(); n++) { JSONObject i = list.optJSONObject(n); if (i == null || !Alarms.known(i) || i.optLong("at") <= now) continue; count++; if (next == 0 || i.optLong("at") < next) next = i.optLong("at"); }
        r.put("count", count); r.put("next", next);
        r.put("missed", Alarms.sp(c).getLong("missedAt", 0));
        call.resolve(r);
    }

    @PluginMethod
    public void open(PluginCall call) {
        String w = call.getString("which", "app"); Uri pkg = Uri.parse("package:" + getContext().getPackageName());
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg);
        if ("overlay".equals(w) && Build.VERSION.SDK_INT >= 23) i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg);
        else if ("fullScreen".equals(w) && Build.VERSION.SDK_INT >= 34) i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg);
        else if ("battery".equals(w) && Build.VERSION.SDK_INT >= 23) i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg);
        try { getContext().startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { call.reject("settings"); return; }
        call.resolve();
    }
}
