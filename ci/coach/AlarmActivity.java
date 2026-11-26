package net.wardyat.thabat;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;
import java.lang.ref.WeakReference;

/** شاشة المنبّه: تملأ الشاشة ولا تُغلق إلا بإجابة. */
public class AlarmActivity extends Activity {
    static boolean visible;
    private static WeakReference<AlarmActivity> current;
    private JSONObject item = new JSONObject();

    static void close() { AlarmActivity a = current == null ? null : current.get(); if (a != null) a.finish(); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new WeakReference<>(this);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        build(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); build(i); }
    @Override protected void onResume() { super.onResume(); visible = true; }
    @Override protected void onPause() { visible = false; super.onPause(); }
    @Override public void onBackPressed() { /* لا خروج بزر الرجوع */ }

    private void build(Intent in) {
        try { item = new JSONObject(in.getStringExtra("item")); } catch (Exception ignored) { }
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL); box.setGravity(Gravity.CENTER); box.setBackgroundColor(Color.parseColor("#0F3D33"));
        box.setPadding(dp(24), dp(40), dp(24), dp(40)); box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        box.addView(text(item.optString("title"), 34, "#FFFFFF"));
        box.addView(text(item.optString("body"), 18, "#BFE0D4"));
        if ("prayer".equals(item.optString("kind"))) {
            button(box, "صلّيتُ في المسجد  (١٠)", "#E0B04A", () -> Alarms.donePrayer(this, item, "mosque"));
            button(box, "صلّيتُ في البيت  (٥)", "#FFFFFF", () -> Alarms.donePrayer(this, item, "home"));
            button(box, "أنا ذاهب للمسجد — اسكت ٣٥ دقيقة", "#9FC9BA", () -> Alarms.snooze(this, item, 35));
            button(box, "بعد ٥ دقائق", "#9FC9BA", () -> Alarms.snooze(this, item, 5));
        } else if ("session".equals(item.optString("kind"))) {
            button(box, "ابدأ الحصة", "#E0B04A", () -> {
                Alarms.sp(this).edit().putBoolean("start", true).commit();
                startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            });
            button(box, "بعد ١٠ دقائق", "#9FC9BA", () -> Alarms.snooze(this, item, 10));
            int left = Alarms.skipsLeft(this);
            if (left > 0) button(box, "ليس الآن — بعد الصلاة القادمة (بقي " + left + ")", "#9FC9BA", () -> Alarms.skip(this, item));
        } else {
            button(box, "ابدأ الآن", "#E0B04A", () -> { Alarms.snooze(this, item, 20); startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)); });
            button(box, "بعد ١٠ دقائق", "#9FC9BA", () -> Alarms.snooze(this, item, 10));
        }
        setContentView(box);
    }

    private TextView text(String s, int size, String color) {
        TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(Color.parseColor(color)); t.setGravity(Gravity.CENTER); t.setPadding(0, 0, 0, dp(18)); return t;
    }

    private void button(LinearLayout box, String label, String color, Runnable act) {
        Button b = new Button(this); b.setText(label); b.setTextSize(19); b.setAllCaps(false); b.setTextColor(Color.parseColor("#0F3D33"));
        GradientDrawable bg = new GradientDrawable(); bg.setColor(Color.parseColor(color)); bg.setCornerRadius(dp(18)); b.setBackground(bg);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(64)); p.setMargins(0, dp(8), 0, dp(8));
        b.setOnClickListener(v -> { stopService(new Intent(this, AlarmService.class)); act.run(); finish(); });
        box.addView(b, p);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
