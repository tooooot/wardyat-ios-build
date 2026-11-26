package net.wardyat.thabat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Vibrator;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;

/** يرنّ ويهتز ويُظهر شاشة المنبّه فوق كل شيء، ويعيدها إن غادرتَها. بعد ٩٠ ثانية بلا رد يعود بعد ٥ دقائق. */
public class AlarmService extends Service {
    private static final String CH = "coach_alarm";
    private final Handler h = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private String raw;
    private int ticks;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        if (in == null || in.getStringExtra("item") == null) { stopSelf(); return START_NOT_STICKY; }
        raw = in.getStringExtra("item"); ticks = 0;
        JSONObject item; try { item = new JSONObject(raw); } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) { NotificationChannel ch = new NotificationChannel(CH, "منبّه المدرّب", NotificationManager.IMPORTANCE_HIGH); ch.setSound(null, null); nm.createNotificationChannel(ch); }
        PendingIntent open = PendingIntent.getActivity(this, 7003, screen(), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(this, CH).setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(item.optString("title")).setContentText(item.optString("body")).setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setOngoing(true)
            .setContentIntent(open).setFullScreenIntent(open, true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(7004, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(7004, n);
        ring();
        show();
        h.removeCallbacksAndMessages(null);
        h.postDelayed(new Runnable() { @Override public void run() {
            if (++ticks >= 9) { try { JSONObject it = new JSONObject(raw); Alarms.snooze(AlarmService.this, it, "session".equals(it.optString("kind")) ? 10 : 5); } catch (Exception ignored) { } AlarmActivity.close(); stopSelf(); return; }
            if (!AlarmActivity.visible) show();
            h.postDelayed(this, 10000);
        } }, 10000);
        return START_NOT_STICKY;
    }

    private Intent screen() { return new Intent(this, AlarmActivity.class).putExtra("item", raw).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); }

    private void show() {   // مع إذن «الظهور فوق التطبيقات» تُفتح الشاشة حتى وأنت تستعمل الجوال
        if (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this)) try { startActivity(screen()); } catch (Exception ignored) { }
    }

    private void ring() {
        stopSound();
        AudioManager au = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null) v.vibrate(new long[]{0, 800, 600}, 0, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        if (au.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) return;   // جوالك على الصامت (في المسجد مثلاً): اهتزاز وشاشة فقط
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            player.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
            player.setLooping(true); player.prepare(); player.start();
        } catch (Exception e) { player = null; }
    }

    private void stopSound() {
        if (player != null) { try { player.stop(); } catch (Exception ignored) { } player.release(); player = null; }
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE); if (v != null) v.cancel();
    }

    @Override public void onDestroy() { h.removeCallbacksAndMessages(null); stopSound(); super.onDestroy(); }
}
