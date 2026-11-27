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
            @Override public void onActivityStarted(android.app.Activity a) { if (a instanceof AlarmActivity) return; if (started++ == 0) { foreground = true; back(); } }
            @Override public void onActivityStopped(android.app.Activity a) { if (a instanceof AlarmActivity || a.isChangingConfigurations()) return; if (--started <= 0) { started = 0; foreground = false; left(); } }
            @Override public void onActivityCreated(android.app.Activity a, android.os.Bundle b) { }
            @Override public void onActivityResumed(android.app.Activity a) { }
            @Override public void onActivityPaused(android.app.Activity a) { }
            @Override public void onActivitySaveInstanceState(android.app.Activity a, android.os.Bundle b) { }
            @Override public void onActivityDestroyed(android.app.Activity a) { }
        });
    }

    private JSONObject active() { JSONObject i = Alarms.obj(getContext(), "active"); return i.optLong("until") > System.currentTimeMillis() ? i : null; }

    /** خرجتَ أثناء الحصة: مهلة ١٠ دقائق ثم منبّه يسمّي ما بقي */
    private void left() { JSONObject i = active(); if (i != null && System.currentTimeMillis() >= Alarms.sp(getContext()).getLong("hold", 0)) Alarms.snooze(getContext(), i, 10); }

    private void back() {
        JSONObject i = active(); if (i == null) return;
        JSONObject s = Alarms.obj(getContext(), "snoozed"), q = Alarms.obj(getContext(), "quiet"); s.remove(Alarms.key(i)); q.remove(Alarms.key(i));
        Alarms.put(getContext(), "snoozed", s); Alarms.put(getContext(), "quiet", q); Alarms.scheduleNext(getContext());
    }

    /** item = ما بقي من الحصة الجارية، أو {} لإنهائها */
    @PluginMethod
    public void session(PluginCall call) {
        JSObject i = call.getObject("item", new JSObject());
        Alarms.put(getContext(), "active", i);
        call.resolve();
    }

    /** بدأتَ الحصة بنفسك: يُلغى «ليس الآن» */
    @PluginMethod
    public void unhold(PluginCall call) {
        Alarms.sp(getContext()).edit().putLong("hold", 0).commit();
        Alarms.scheduleNext(getContext());
        call.resolve();
    }

    @PluginMethod
    public void takeStart(PluginCall call) {
        JSObject r = new JSObject(); r.put("start", Alarms.sp(getContext()).getBoolean("start", false));
        Alarms.sp(getContext()).edit().putBoolean("start", false).commit();
        call.resolve(r);
    }

    @PluginMethod
    public void set(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        Context c = getContext();
        Alarms.put(c, "list", items);
        Alarms.put(c, "done", new JSONObject());   // القائمة الجديدة لا تحوي ما أُنجز
        if (items.length() == 0) { Alarms.put(c, "snoozed", new JSONObject()); Alarms.put(c, "quiet", new JSONObject()); }
        // تأجيل لمهمة أُنجزت (لم تعد في القائمة) يُحذف
        java.util.Set<String> keys = new java.util.HashSet<>(); keys.add("test|test"); keys.add("test|session");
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
        r.put("skipped", Alarms.sp(c).getLong("skipped", 0));
        r.put("hold", Alarms.sp(c).getLong("hold", 0));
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
            boolean ses = "session".equals(call.getString("kind", "prayer"));
            JSONObject i = new JSONObject().put("kind", ses ? "session" : "prayer").put("date", "test").put("prayer", ses ? "" : "test")
                .put("title", ses ? "حصة المدرّب" : "تجربة المنبّه").put("body", call.getString("body", "هكذا ألاحقك. اختر أي زر لإيقافه."));
            Alarms.snooze(getContext(), i, 0);
            JSONObject s = Alarms.obj(getContext(), "snoozed"); s.getJSONObject(Alarms.key(i)).put("at", System.currentTimeMillis() + 10000); Alarms.put(getContext(), "snoozed", s);
            Alarms.scheduleNext(getContext());
        } catch (Exception e) { call.reject("test"); return; }
        call.resolve();
    }
}
