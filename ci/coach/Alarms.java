package net.wardyat.thabat;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** قائمة منبّهات المدرّب: لا نضبط في النظام إلا الأقرب، ثم نضبط التالي عند رنينه. */
final class Alarms {
    static SharedPreferences sp(Context c) { return c.getSharedPreferences("coach_alarm", Context.MODE_PRIVATE); }
    static JSONArray arr(Context c, String k) { try { return new JSONArray(sp(c).getString(k, "[]")); } catch (Exception e) { return new JSONArray(); } }
    static JSONObject obj(Context c, String k) { try { return new JSONObject(sp(c).getString(k, "{}")); } catch (Exception e) { return new JSONObject(); } }
    static void put(Context c, String k, Object v) { sp(c).edit().putString(k, v.toString()).commit(); }
    /** مفتاح المهمة: صلاة بعينها في يومها، أو العادات */
    static String key(JSONObject i) { return i.optString("date") + "|" + ("prayer".equals(i.optString("kind")) ? i.optString("prayer") : i.optString("kind")); }

    static synchronized void scheduleNext(Context c) {
        long now = System.currentTimeMillis();
        JSONArray list = arr(c, "list"); JSONObject quiet = obj(c, "quiet"), snoozed = obj(c, "snoozed"), done = obj(c, "done");
        JSONObject best = null;
        java.util.List<JSONObject> all = new java.util.ArrayList<>();
        for (int n = 0; n < list.length(); n++) { JSONObject i = list.optJSONObject(n); if (i != null && i.optLong("at") >= quiet.optLong(key(i))) all.add(i); }
        for (java.util.Iterator<String> it = snoozed.keys(); it.hasNext(); ) { JSONObject i = snoozed.optJSONObject(it.next()); if (i != null && (i.optLong("until") == 0 || i.optLong("at") < i.optLong("until"))) all.add(i); }
        long hold = sp(c).getLong("hold", 0);
        for (JSONObject i : all) {
            if ("session".equals(i.optString("kind")) && !"test".equals(i.optString("date")) && i.optLong("at") < hold) continue;
            if (i.optLong("at") <= now + 1000 || done.has(key(i))) continue;
            if (best == null || i.optLong("at") < best.optLong("at") || (i.optLong("at") == best.optLong("at") && "prayer".equals(i.optString("kind")))) best = i;
        }
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        Intent fire = new Intent(c, AlarmReceiver.class);
        if (best != null) fire.putExtra("item", best.toString());
        PendingIntent pi = PendingIntent.getBroadcast(c, 7001, fire, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (best == null) return;
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, best.optLong("at"), pi);
            else {
                PendingIntent show = PendingIntent.getActivity(c, 7002, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(best.optLong("at"), show), pi);
            }
        } catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, best.optLong("at"), pi); }
    }

    static synchronized void snooze(Context c, JSONObject item, int minutes) {
        try {
            JSONObject i = new JSONObject(item.toString()), quiet = obj(c, "quiet"), snoozed = obj(c, "snoozed");
            long at = System.currentTimeMillis() + minutes * 60000L;
            i.put("at", at); quiet.put(key(i), at); snoozed.put(key(i), i);
            put(c, "quiet", quiet); put(c, "snoozed", snoozed);
        } catch (Exception ignored) { }
        scheduleNext(c);
    }

    static int skipsLeft(Context c) { return 2 - sp(c).getInt("skips_" + today(), 0); }
    private static String today() { return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date()); }

    /** «ليس الآن»: لا حصة حتى موعد ما بعد الصلاة القادمة (مرتان في اليوم) */
    static synchronized void skip(Context c, JSONObject item) {
        try {
            // موعد الحصة بعد الصلاة القادمة = أول حصة مجدولة تأتي بعد أكثر من ٤٠ دقيقة؛ وإن لم توجد فلا شيء بقية اليوم
            long now = System.currentTimeMillis(), hold = 0; JSONArray list = arr(c, "list");
            for (int n = 0; n < list.length(); n++) { JSONObject i = list.optJSONObject(n); if (i != null && "session".equals(i.optString("kind")) && i.optLong("at") > now + 40 * 60000L && (hold == 0 || i.optLong("at") < hold)) hold = i.optLong("at"); }
            java.util.Calendar mid = java.util.Calendar.getInstance(); mid.add(java.util.Calendar.DATE, 1); mid.set(java.util.Calendar.HOUR_OF_DAY, 0); mid.set(java.util.Calendar.MINUTE, 0);
            if (hold == 0 || hold > mid.getTimeInMillis()) hold = mid.getTimeInMillis();
            JSONObject q = obj(c, "quiet"), s = obj(c, "snoozed");
            q.remove(key(item)); s.remove(key(item));
            put(c, "quiet", q); put(c, "snoozed", s); put(c, "active", new JSONObject());
            sp(c).edit().putLong("hold", hold).putLong("skipped", now).commit();
            if (!"test".equals(item.optString("date"))) sp(c).edit().putInt("skips_" + today(), 2 - skipsLeft(c) + 1).commit();
        } catch (Exception ignored) { }
        scheduleNext(c);
    }

    static synchronized void donePrayer(Context c, JSONObject item, String where) {
        try {
            if (!"test".equals(item.optString("date"))) {
                JSONArray a = arr(c, "actions"); a.put(new JSONObject().put("date", item.optString("date")).put("prayer", item.optString("prayer")).put("where", where)); put(c, "actions", a);
                JSONObject d = obj(c, "done"); d.put(key(item), true); put(c, "done", d);
            }
            JSONObject s = obj(c, "snoozed"); s.remove(key(item)); put(c, "snoozed", s);
        } catch (Exception ignored) { }
        scheduleNext(c);
    }
}
