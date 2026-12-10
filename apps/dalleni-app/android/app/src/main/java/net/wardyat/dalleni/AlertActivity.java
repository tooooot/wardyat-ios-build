package net.wardyat.dalleni;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** شاشة تنبيه كاملة فوق قفل الشاشة، تُغلق تلقائياً بعد 45 ثانية. بصوت واهتزاز للطلبات العاجلة، أو صامتة (silent=true) لمتابعة التسجيل. */
public class AlertActivity extends Activity {
  private Ringtone tone;
  private Vibrator vib;
  private final Handler h = new Handler(Looper.getMainLooper());

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
    else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);

    final Intent src = getIntent();
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setGravity(Gravity.CENTER);
    root.setBackgroundColor(Color.parseColor("#233D7B"));
    root.setPadding(48, 48, 48, 48);
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

    TextView t = new TextView(this);
    t.setText(src.getStringExtra("title"));
    t.setTextColor(Color.parseColor("#FFD13C"));
    t.setTextSize(30);
    t.setTypeface(Typeface.DEFAULT_BOLD);
    t.setGravity(Gravity.CENTER);
    root.addView(t);

    TextView body = new TextView(this);
    body.setText(src.getStringExtra("body"));
    body.setTextColor(Color.WHITE);
    body.setTextSize(22);
    body.setGravity(Gravity.CENTER);
    body.setPadding(0, 32, 0, 96);
    root.addView(body);

    boolean silent = src.getBooleanExtra("silent", false);
    String btns = src.getStringExtra("btns");
    if (btns != null && addChaseButtons(root, src.getStringExtra("t"), btns)) {
      setContentView(root);
      ring(silent);
      h.postDelayed(this::finish, 120000);
      return;
    }
    Button open = btn(silent ? "أكمل التسجيل" : "فتح الطلب", "#1E8E3E", Color.WHITE);
    open.setOnClickListener(v -> {
      Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      if (src.getStringExtra("id") != null) i.putExtra("id", src.getStringExtra("id"));
      startActivity(i);
      finish();
    });
    root.addView(open, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 190));
    Button skip = btn("تجاهل", "#FFFFFF33", Color.WHITE);
    skip.setOnClickListener(v -> finish());
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 150);
    lp.topMargin = 36;
    root.addView(skip, lp);
    setContentView(root);

    ring(silent);
    h.postDelayed(this::finish, 45000);
  }

  /** أزرار الملاحقة من الخادم: post ينفّذ مباشرة، tel يتصل، open يفتح التطبيق (شاشة الملاحقة بقوائمها) */
  private boolean addChaseButtons(LinearLayout root, String token, String json) {
    try {
      org.json.JSONArray arr = new org.json.JSONArray(json);
      if (arr.length() == 0) return false;
      for (int k = 0; k < arr.length(); k++) {
        org.json.JSONObject x = arr.getJSONObject(k);
        String kind = x.optString("kind"), color = x.optString("color");
        Button b = btn(x.optString("label"), "green".equals(color) ? "#1E8E3E" : "red".equals(color) ? "#C5392B" : "#3B5BA9", Color.WHITE);
        b.setTextSize(22);
        b.setOnClickListener(v -> {
          if ("tel".equals(kind)) { startActivity(new Intent(Intent.ACTION_DIAL, android.net.Uri.parse("tel:+" + x.optString("phone")))); finish(); }
          else if ("post".equals(kind)) {
            v.setEnabled(false); stopRing();
            new Thread(() -> { String msg = ChaseApi.act(token, x.optString("id"), x.optString("arg")); h.post(() -> { android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_LONG).show(); finish(); }); }).start();
          } else { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)); finish(); }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 160);
        lp.topMargin = 24;
        root.addView(b, lp);
      }
      Button later = btn("لاحقاً", "#FFFFFF33", Color.WHITE);
      later.setTextSize(18);
      later.setOnClickListener(v -> finish());
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 120);
      lp.topMargin = 36;
      root.addView(later, lp);
      return true;
    } catch (Exception e) { return false; }
  }

  private void stopRing() {
    try { if (tone != null) tone.stop(); } catch (Exception ignored) {}
    try { if (vib != null) vib.cancel(); } catch (Exception ignored) {}
  }

  private void ring(boolean silent) {
    if (!silent) {
      try {
        tone = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
        if (tone != null) { if (Build.VERSION.SDK_INT >= 28) tone.setLooping(true); tone.play(); }
      } catch (Exception ignored) {}
      try {
        vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        long[] pat = {0, 700, 500};
        if (vib != null) { if (Build.VERSION.SDK_INT >= 26) vib.vibrate(VibrationEffect.createWaveform(pat, 0)); else vib.vibrate(pat, 0); }
      } catch (Exception ignored) {}
    }
  }

  private Button btn(String text, String bg, int fg) {
    Button b = new Button(this);
    b.setText(text);
    b.setTextColor(fg);
    b.setTextSize(26);
    b.setTypeface(Typeface.DEFAULT_BOLD);
    GradientDrawable g = new GradientDrawable();
    g.setColor(Color.parseColor(bg));
    g.setCornerRadius(60);
    b.setBackground(g);
    return b;
  }

  @Override
  protected void onDestroy() {
    h.removeCallbacksAndMessages(null);
    try { if (tone != null) tone.stop(); } catch (Exception ignored) {}
    try { if (vib != null) vib.cancel(); } catch (Exception ignored) {}
    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    nm.cancel(getIntent().getStringExtra("btns") != null ? 7003 : getIntent().getBooleanExtra("silent", false) ? 7002 : 7001);
    super.onDestroy();
  }
}
