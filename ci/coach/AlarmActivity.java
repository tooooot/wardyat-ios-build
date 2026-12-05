package net.wardyat.thabat;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONObject;
import java.lang.ref.WeakReference;

/** شاشة المنبّه (صفحة assets/coach/alarm.html): تملأ الشاشة، أزرارها كبيرة بألوان وصور. */
public class AlarmActivity extends Activity {
    private static WeakReference<AlarmActivity> current;
    private JSONObject item = new JSONObject();
    private WebView web;

    static void close() { AlarmActivity a = current == null ? null : current.get(); if (a != null) a.finish(); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new WeakReference<>(this);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0F3D33"));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "A");
        // أندرويد يرسم تحت أشرطة النظام: نحجز مساحتها حتى لا تختفي الأزرار
        android.widget.FrameLayout box = new android.widget.FrameLayout(this);
        box.setBackgroundColor(Color.parseColor("#0F3D33"));
        box.addView(web);
        setContentView(box);
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(box, (v, in) -> {
            androidx.core.graphics.Insets s = in.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() | androidx.core.view.WindowInsetsCompat.Type.displayCutout());
            v.setPadding(s.left, s.top, s.right, s.bottom);
            return androidx.core.view.WindowInsetsCompat.CONSUMED;
        });
        load(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); load(i); }
    @Override protected void onDestroy() { if (web != null) web.destroy(); web = null; super.onDestroy(); }
    @Override public void onBackPressed() { /* لا خروج بزر الرجوع */ }

    /** أزرار رفع الصوت وخفضه تُسكت المنبّه */
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent e) {
        int k = e.getKeyCode();
        if (k == android.view.KeyEvent.KEYCODE_VOLUME_UP || k == android.view.KeyEvent.KEYCODE_VOLUME_DOWN || k == android.view.KeyEvent.KEYCODE_VOLUME_MUTE) {
            if (e.getAction() == android.view.KeyEvent.ACTION_DOWN) AlarmService.quiet("volume");
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    private void load(Intent in) {
        String raw = in.getStringExtra("item"); if (raw == null) { finish(); return; }
        try {
            JSONObject next = new JSONObject(raw);
            if (next.optLong("log") == item.optLong("log") && item.length() > 0) return;   // نفس المنبّه: لا نعيد تحميل الشاشة
            item = next;
        } catch (Exception e) { finish(); return; }
        web.loadUrl("file:///android_asset/coach/alarm.html");
    }

    private void stopRinging() { stopService(new Intent(this, AlarmService.class)); }

    private class Bridge {
        @JavascriptInterface public String info() {
            try {
                JSONObject o = new JSONObject(item.toString());
                o.put("prayed", Alarms.prayed(AlarmActivity.this, item));
                o.put("left", Alarms.left(AlarmActivity.this, item));
                o.put("sound", "adhan".equals(item.optString("kind")) && !item.optBoolean("snooze") && ((AudioManager) getSystemService(Context.AUDIO_SERVICE)).getRingerMode() == AudioManager.RINGER_MODE_NORMAL);
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }
        @JavascriptInterface public void quiet() { runOnUiThread(() -> AlarmService.quiet("button")); }
        @JavascriptInterface public void act(String a) { runOnUiThread(() -> {
            stopRinging();
            if ("close".equals(a)) { finish(); return; }
            Alarms.result(AlarmActivity.this, item, a);
            if ("mosque".equals(a) || "home".equals(a)) Alarms.donePrayer(AlarmActivity.this, item, a);
            else if ("nextprayer".equals(a)) {
                long until = Alarms.skipLessons(AlarmActivity.this, item);
                android.widget.Toast.makeText(AlarmActivity.this, "أذكّرك بالحصة الساعة " + new java.text.SimpleDateFormat("h:mm", java.util.Locale.US).format(new java.util.Date(until)), android.widget.Toast.LENGTH_LONG).show();
                finish();
            }
            else if ("later10".equals(a)) { Alarms.snooze(AlarmActivity.this, item, 10); finish(); }
            else if ("start".equals(a)) {
                Alarms.sp(AlarmActivity.this).edit().putBoolean("start", true).commit();
                startActivity(new Intent(AlarmActivity.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
                finish();
            }
            else if ("dismiss".equals(a)) finish();
        }); }
    }
}
