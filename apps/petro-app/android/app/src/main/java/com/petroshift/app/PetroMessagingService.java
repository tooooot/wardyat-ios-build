package com.petroshift.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/**
 * يستلم رسائل FCM (بيانات فقط، أولوية عالية) لنداء الكورة ويبني الإشعار بنفسه:
 *  - قناة عالية الأهمية + ظهور كامل على شاشة القفل
 *  - fullScreenIntent → CallActivity (شاشة النداء الكاملة فوق القفل، كمكالمة)
 *  - زرّا «جاي معكم» و«مشغول» في الإشعار نفسه
 * إن كان التطبيق مفتوحاً لا نبني شيئاً: الواجهة تعرض نافذة الرد بنفسها (نمرّر الرسالة للإضافة الأصلية).
 */
public class PetroMessagingService extends MessagingService {
    static final String CHANNEL_ID = "football_call";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        Map<String, String> d = message.getData();
        String type = d.get("type");
        boolean football = type != null && type.startsWith("football");
        if (!football) { super.onMessageReceived(message); return; }
        if (FootballCallState.foreground) { super.onMessageReceived(message); return; }
        showCall(this, d);
    }

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "نداء الكورة", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("تجمّعات الكورة ونداء الكابتن");
        ch.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] { 0, 400, 200, 400, 200, 600 });
        ch.enableLights(true);
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        nm.createNotificationChannel(ch);
    }

    private static Intent withData(Intent i, Map<String, String> d, String action) {
        return i.putExtra(FootballCallState.EXTRA_MARK, true)
                .putExtra(FootballCallState.EXTRA_GATHERING, d.get("gatheringId"))
                .putExtra(FootballCallState.EXTRA_FIELD, d.get("fieldId"))
                .putExtra(FootballCallState.EXTRA_TYPE, d.get("type"))
                .putExtra(FootballCallState.EXTRA_TITLE, d.get("title"))
                .putExtra(FootballCallState.EXTRA_BODY, d.get("body"))
                .putExtra(FootballCallState.EXTRA_ACTION, action);
    }

    static void showCall(Context ctx, Map<String, String> d) {
        ensureChannel(ctx);
        String title = d.get("title") != null ? d.get("title") : "⚽ تجمّع الكورة";
        String body = d.get("body") != null ? d.get("body") : "";
        String gid = d.get("gatheringId") != null ? d.get("gatheringId") : "";
        int id = gid.isEmpty() ? (int) (System.currentTimeMillis() & 0x7fffffff) : gid.hashCode();
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

        PendingIntent full = PendingIntent.getActivity(ctx, id,
                withData(new Intent(ctx, CallActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION), d, "open"), flags);
        PendingIntent open = PendingIntent.getActivity(ctx, id + 1,
                withData(new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), d, "open"), flags);
        PendingIntent join = PendingIntent.getActivity(ctx, id + 2,
                withData(new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), d, "join"), flags);
        PendingIntent busy = PendingIntent.getActivity(ctx, id + 3,
                withData(new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), d, "busy"), flags);

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_football)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setAutoCancel(true)
                .setTimeoutAfter(30 * 60 * 1000L)
                .setContentIntent(open)
                .setFullScreenIntent(full, true)
                .addAction(0, "🙋 جاي معكم", join)
                .addAction(0, "😅 مشغول", busy);

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        // بلا إذن الإشعارات (أندرويد 13+) يُهمَل الاستدعاء بصمت؛ لا نكسر شيئاً
        try { if (nm != null) nm.notify(id, b.build()); } catch (SecurityException ignored) { /* لا إذن */ }
    }
}
