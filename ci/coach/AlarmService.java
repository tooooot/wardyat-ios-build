package net.wardyat.thabat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.os.SystemClock;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Vibrator;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;

/**
 * يُظهر شاشة المنبّه فوق كل شيء دقيقة واحدة. عند وقت الصلاة: الأذان كاملاً مرة واحدة. في غيره: طرقات هادئة، ثم صوت يشرح الأزرار (لمن لا يقرأ)، ثم الطرقات.
 * coach2 صامت: يضيء الشاشة فقط. من لم يرد يبقى له إشعار صامت، بلا إعادة.
 */
public class AlarmService extends Service {
    private static final String CH = "coach_alarm", MISSED = "coach_missed";
    private final Handler h = new Handler(Looper.getMainLooper());
    private MediaPlayer player, voice;
    private String raw;
    private static AlarmService live;
    private boolean quiet;
    private long since;
    /** زر التشغيل الجانبي يطفئ الشاشة أو يضيئها: كلاهما يُسكت المنبّه (إضاءة المنبّه نفسه للشاشة في أول ثوانيه لا تُحسب) */
    private final BroadcastReceiver power = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (SystemClock.elapsedRealtime() - since > (Intent.ACTION_SCREEN_ON.equals(i.getAction()) ? 5000 : 800)) quiet("power");
        }
    };

    /** يُسكت الصوت والاهتزاز وتبقى الشاشة وأزرارها */
    static void quiet(String by) {
        AlarmService s = live; if (s == null || s.quiet) return;
        s.quiet = true; s.stopSound();
        android.util.Log.i("coach", "quiet " + by);
    }

    @Override public void onCreate() {
        super.onCreate(); live = this;
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF); f.addAction(Intent.ACTION_SCREEN_ON);
        androidx.core.content.ContextCompat.registerReceiver(this, power, f, androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        if (in == null || in.getStringExtra("item") == null) { stopSelf(); return START_NOT_STICKY; }
        h.removeCallbacksAndMessages(null); stopSound(); quiet = false; since = SystemClock.elapsedRealtime();
        raw = in.getStringExtra("item");
        final JSONObject item; try { item = new JSONObject(raw); } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "منبّه المدرّب", NotificationManager.IMPORTANCE_HIGH); ch.setSound(null, null); ch.enableVibration(false); nm.createNotificationChannel(ch);
            NotificationChannel m = new NotificationChannel(MISSED, "منبّه فاتك", NotificationManager.IMPORTANCE_LOW); nm.createNotificationChannel(m);
        }
        PendingIntent open = PendingIntent.getActivity(this, 7003, screen(), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(this, CH).setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(item.optString("title")).setContentText(item.optString("body")).setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setOngoing(true)
            .setContentIntent(open).setFullScreenIntent(open, true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(7004, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(7004, n);
        int wait = "coach2".equals(item.optString("kind")) ? 60000 : ring(item);
        show();
        h.postDelayed(() -> {   // بلا رد (دقيقة، أو حتى ينتهي الأذان)
            Alarms.result(this, item, "ignored");
            Notification missed = new NotificationCompat.Builder(this, MISSED).setSmallIcon(getApplicationInfo().icon)
                .setContentTitle(item.optString("title")).setContentText(item.optString("body")).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(this, 7005, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build();
            try { nm.notify(7006, missed); } catch (SecurityException ignored) { }
            AlarmActivity.close(); stopSelf();
        }, wait);
        return START_NOT_STICKY;
    }

    private Intent screen() { return new Intent(this, AlarmActivity.class).putExtra("item", raw).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); }

    private void show() {   // مع إذن «الظهور فوق التطبيقات» تُفتح الشاشة حتى وأنت تستعمل الجوال
        if (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this)) try { startActivity(screen()); } catch (Exception ignored) { }
    }

    private static AudioAttributes alarmAudio() { return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(); }

    /** يعيد مدة بقاء الشاشة بالملّي ثانية. */
    private int ring(JSONObject item) {
        AudioManager au = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        boolean adhan = "adhan".equals(item.optString("kind")) && !item.optBoolean("snooze");   // التذكير المؤجَّل رنّة لا أذان
        boolean normal = au.getRingerMode() == AudioManager.RINGER_MODE_NORMAL;
        if (v != null) v.vibrate(new long[]{0, 800, 600}, 0, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        h.postDelayed(() -> { if (v != null) v.cancel(); }, adhan && normal ? 3000 : 20000);
        if (!normal) return 60000;   // جوالك على الصامت (في المسجد مثلاً): اهتزاز وشاشة فقط
        if (adhan) try {   // أذان الحرم المكي: 3omar Faruq، ويكيميديا كومنز، CC BY 3.0
            AssetFileDescriptor fd = getAssets().openFd("coach/adhan_haram.ogg");
            player = new MediaPlayer();
            player.setAudioAttributes(alarmAudio());
            player.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength()); fd.close();
            player.prepare(); player.start();
            android.util.Log.i("coach", "adhan " + player.getDuration() + "ms");
            return player.getDuration() + 10000;
        } catch (Exception e) { android.util.Log.e("coach", "adhan", e); player = null; }
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(alarmAudio());
            AssetFileDescriptor fd = getAssets().openFd("coach/knock.wav");   // طرقات لا موسيقى
            player.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength()); fd.close();
            player.setLooping(true); player.prepare(); player.start();
        } catch (Exception e) { player = null; }
        String file = !Alarms.prayed(this, item) ? "ask" : "session";
        h.postDelayed(() -> speak(file), 7000);
        h.postDelayed(() -> { if (player != null) try { player.pause(); } catch (Exception ignored) { } }, 30000);   // نصف دقيقة صوت ثم هدوء
        return 60000;
    }

    private void speak(String file) {
        if (quiet) return;
        try {
            if (player != null) player.pause();
            AssetFileDescriptor fd = getAssets().openFd("coach/" + file + ".mp3");
            voice = new MediaPlayer();
            voice.setAudioAttributes(alarmAudio());
            voice.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength()); fd.close();
            voice.setOnCompletionListener(m -> { if (player != null) try { player.start(); } catch (Exception ignored) { } });
            voice.prepare(); voice.start();
        } catch (Exception e) { if (player != null) try { player.start(); } catch (Exception ignored) { } }
    }

    private void stopSound() {
        if (player != null) { try { player.stop(); } catch (Exception ignored) { } player.release(); player = null; }
        if (voice != null) { try { voice.stop(); } catch (Exception ignored) { } voice.release(); voice = null; }
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE); if (v != null) v.cancel();
    }

    @Override public void onDestroy() { if (live == this) live = null; try { unregisterReceiver(power); } catch (Exception ignored) { } h.removeCallbacksAndMessages(null); stopSound(); super.onDestroy(); }
}
