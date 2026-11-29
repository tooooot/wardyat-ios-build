package net.wardyat.thabat;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * منبّهات المدرّب: لكل صلاة ثلاثة على الأكثر (pre قبل الأذان، ثم adhan، ثم coach2 صامت بعد ساعة)، ولا إعادة إلا بطلب المستخدم.
 * لا نضبط في النظام إلا الأقرب، ثم نضبط التالي عند رنينه. وكل رنّة تُسجَّل.
 */
final class Alarms {
    static SharedPreferences sp(Context c) { return c.getSharedPreferences("coach_alarm", Context.MODE_PRIVATE); }
    static JSONArray arr(Context c, String k) { try { return new JSONArray(sp(c).getString(k, "[]")); } catch (Exception e) { return new JSONArray(); } }
    static JSONObject obj(Context c, String k) { try { return new JSONObject(sp(c).getString(k, "{}")); } catch (Exception e) { return new JSONObject(); } }
    static void put(Context c, String k, Object v) { sp(c).edit().putString(k, v.toString()).commit(); }

    static String key(JSONObject i) { return i.optString("date") + "|" + i.optString("prayer") + "|" + i.optString("kind"); }
    static boolean known(JSONObject i) { String k = i.optString("kind"); return "adhan".equals(k) || "pre".equals(k) || "coach2".equals(k); }
    static boolean prayed(Context c, JSONObject i) { return obj(c, "done").has(i.optString("date") + "|" + i.optString("prayer")); }
    /** ما بقي من مهام ذلك اليوم: [{id,name}] */
    static JSONArray left(Context c, JSONObject i) { JSONArray a = obj(c, "tasks").optJSONArray(i.optString("date")); return a == null ? new JSONArray() : a; }
    /** هل بقي لهذا المنبّه داعٍ؟ */
    static boolean needed(Context c, JSONObject i) {
        if ("adhan".equals(i.optString("kind"))) return !prayed(c, i);
        if ("pre".equals(i.optString("kind"))) return left(c, i).length() > 0;
        return !prayed(c, i) || left(c, i).length() > 0;
    }

    /** وقت الصلاة من الأذان إلى ساعة بعده: لا يرن فيه غير الأذان (وتذكيره الذي طلبتَه قبل الإقامة). يعيد متى يُسمح، أو صفراً */
    static long quietUntil(Context c, JSONObject i) {
        long now = System.currentTimeMillis(); JSONArray a = arr(c, "adhans"); boolean adhan = "adhan".equals(i.optString("kind"));
        for (int n = 0; n < a.length(); n++) {
            long t = a.optLong(n);
            if (now < t || now >= t + 60 * 60000L) continue;
            if (adhan && (!i.optBoolean("snooze") || now < t + 15 * 60000L)) return 0;
            return t + 60 * 60000L;
        }
        return 0;
    }

    static synchronized void scheduleNext(Context c) {
        long now = System.currentTimeMillis();
        JSONArray list = arr(c, "list"); JSONObject snoozed = obj(c, "snoozed");
        java.util.List<JSONObject> all = new java.util.ArrayList<>();
        for (int n = 0; n < list.length(); n++) { JSONObject i = list.optJSONObject(n); if (i != null) all.add(i); }
        for (java.util.Iterator<String> it = snoozed.keys(); it.hasNext(); ) { JSONObject i = snoozed.optJSONObject(it.next()); if (i != null) all.add(i); }
        JSONObject best = null;
        for (JSONObject i : all) {
            if (!known(i) || i.optLong("at") <= now + 1000) continue;
            if (best == null || i.optLong("at") < best.optLong("at")) best = i;
        }
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        Intent fire = new Intent(c, AlarmReceiver.class);
        if (best != null) fire.putExtra("item", best.toString());
        PendingIntent pi = PendingIntent.getBroadcast(c, 7001, fire, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        // يُسجَّل الموعد المسلَّم لأندرويد حين يتغيّر: إن لم يتبعه رنين عرفنا أن النظام لم ينفّذه
        String given = best == null ? "none" : "next " + new java.text.SimpleDateFormat("dd HH:mm", java.util.Locale.US).format(new java.util.Date(best.optLong("at"))) + " " + best.optString("kind") + (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms() ? " inexact" : "");
        if (!given.equals(sp(c).getString("given", ""))) { sp(c).edit().putString("given", given).commit(); event(c, given); }
        if (best == null) return;
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, best.optLong("at"), pi);
            else {
                PendingIntent show = PendingIntent.getActivity(c, 7002, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(best.optLong("at"), show), pi);
            }
        } catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, best.optLong("at"), pi); }
    }

    /** تأجيل: بطلب المستخدم (١٠ دقائق)، أو لأنه في مكالمة أو داخل التطبيق */
    static synchronized void snooze(Context c, JSONObject item, int minutes) { snoozeAt(c, item, System.currentTimeMillis() + minutes * 60000L); }

    static synchronized void snoozeAt(Context c, JSONObject item, long at) {
        try {
            JSONObject i = new JSONObject(item.toString()), snoozed = obj(c, "snoozed");
            i.put("at", at); i.put("snooze", true); i.remove("log");
            snoozed.put(key(i), i); put(c, "snoozed", snoozed);
        } catch (Exception ignored) { }
        scheduleNext(c);
    }

    /** يرسل السجل إلى خادم المالك من المنبّه نفسه دون فتح التطبيق؛ ما فشل يُعاد مع الإرسال التالي */
    static void sync(Context c) {
        final String url = sp(c).getString("url", ""), session = sp(c).getString("session", "");
        if (url.isEmpty() || session.isEmpty()) return;
        final JSONArray all = arr(c, "log"), last = new JSONArray();
        for (int n = Math.max(0, all.length() - 90); n < all.length(); n++) last.put(all.opt(n));
        new Thread(() -> {
            try {
                java.net.HttpURLConnection h = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                h.setRequestMethod("POST"); h.setDoOutput(true); h.setConnectTimeout(8000); h.setReadTimeout(8000);
                h.setRequestProperty("Content-Type", "application/json"); h.setRequestProperty("X-Session", session);
                try (java.io.OutputStream o = h.getOutputStream()) { o.write(new JSONObject().put("entries", last).toString().getBytes("UTF-8")); }
                android.util.Log.i("coach", "sync " + h.getResponseCode()); h.disconnect();
            } catch (Exception e) { android.util.Log.w("coach", "sync", e); }
        }).start();
    }

    /** حدث من أحداث المنبّه نفسه (جدولة، إقلاع، إنجاز) */
    static synchronized void event(Context c, String what) {
        try { log(c, new JSONObject().put("kind", "sys"), what); } catch (Exception ignored) { }
    }

    /** سجل التنبيهات: سطر لكل موعد، ونتيجته تُكتب فيه لاحقاً. يُحفظ آخر ٣٠٠ */
    static synchronized long log(Context c, JSONObject item, String result) {
        long t = System.currentTimeMillis();
        try {
            JSONArray a = arr(c, "log");
            a.put(new JSONObject().put("t", t).put("kind", item.optString("kind")).put("prayer", item.optString("prayer")).put("snooze", item.optBoolean("snooze")).put("r", result));
            while (a.length() > 300) a.remove(0);
            put(c, "log", a);
        } catch (Exception ignored) { }
        sync(c);
        return t;
    }

    static synchronized void result(Context c, JSONObject item, String result) {
        try {
            long t = item.optLong("log"); JSONArray a = arr(c, "log");
            for (int n = a.length() - 1; n >= 0; n--) { JSONObject e = a.optJSONObject(n); if (e != null && e.optLong("t") == t) { e.put("r", e.optString("r").isEmpty() ? result : e.optString("r") + "," + result); break; } }
            put(c, "log", a);
        } catch (Exception ignored) { }
        sync(c);
    }

    static synchronized void donePrayer(Context c, JSONObject item, String where) {
        try {
            JSONArray a = arr(c, "actions"); a.put(new JSONObject().put("date", item.optString("date")).put("prayer", item.optString("prayer")).put("where", where)); put(c, "actions", a);
            JSONObject d = obj(c, "done"); d.put(item.optString("date") + "|" + item.optString("prayer"), where); put(c, "done", d);
        } catch (Exception ignored) { }
        scheduleNext(c);
    }

    static String today() { return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date()); }

    /** إنجاز مهمة من داخل صفحة الدرس: يسقط منبّهها فوراً */
    static synchronized void doneTask(Context c, String task) {
        try {
            JSONObject all = obj(c, "tasks"); JSONArray a = all.optJSONArray(today()), keep = new JSONArray();
            if (a == null) return;
            for (int n = 0; n < a.length(); n++) { JSONObject t = a.optJSONObject(n); if (t != null && !task.equals(t.optString("id"))) keep.put(t); }
            all.put(today(), keep); put(c, "tasks", all);
            event(c, "done " + task);
        } catch (Exception ignored) { }
    }
}
