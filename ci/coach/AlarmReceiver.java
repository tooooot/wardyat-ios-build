package net.wardyat.thabat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        String raw = in.getStringExtra("item");
        if (raw == null) { Alarms.event(c, "boot"); Alarms.sp(c).edit().remove("given").commit(); Alarms.scheduleNext(c); return; }   // إقلاع الجهاز أو تحديث التطبيق
        try {
            JSONObject item = new JSONObject(raw);
            Alarms.fired(c, item);
            JSONObject s = Alarms.obj(c, "snoozed"); s.remove(Alarms.key(item)); Alarms.put(c, "snoozed", s);
            AudioManager au = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (!Alarms.needed(c, item)) Alarms.log(c, item, "noneed");   // أنجزتَ: لا يرن
            else if (Alarms.quietUntil(c, item) > 0) { Alarms.log(c, item, "inprayer"); Alarms.snoozeAt(c, item, Alarms.quietUntil(c, item)); }
            else if (au.getMode() != AudioManager.MODE_NORMAL) { Alarms.log(c, item, "call"); Alarms.snooze(c, item, 5); }
            else if (!"adhan".equals(item.optString("kind")) && CoachAlarmPlugin.foreground) { Alarms.log(c, item, "inapp"); Alarms.snooze(c, item, 10); }
            else {
                item.put("log", Alarms.log(c, item, ""));
                ContextCompat.startForegroundService(c, new Intent(c, AlarmService.class).putExtra("item", item.toString()));
            }
        } catch (Exception e) { android.util.Log.e("coach", "ring", e); }
        Alarms.scheduleNext(c);
    }
}
