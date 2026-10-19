package com.petroshift.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * شاشة نداء الكورة الكاملة فوق القفل (مثل المكالمة). نعرض هنا الملعب والوقت وزرّين فقط؛
 * لا نفتح التطبيق نفسه فوق القفل حتى لا تظهر بيانات الراتب لمن يحمل الجوال: الضغط يطلب فتح القفل أولاً.
 */
public class CallActivity extends Activity {
    private final Handler h = new Handler(Looper.getMainLooper());
    private Intent src;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        src = getIntent();
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(build());
        // لا نبقي الشاشة مضاءة إلى الأبد إن لم يردّ أحد
        h.postDelayed(this::finish, 90_000);
    }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private View build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setPadding(dp(24), dp(72), dp(24), dp(48));
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { 0xFF0B7A3B, 0xFF064424 });
        root.setBackground(bg);

        TextView ball = text("⚽", 96, Color.WHITE, false);
        root.addView(ball, lp(ViewGroup.LayoutParams.WRAP_CONTENT, 0));

        String title = src.getStringExtra(FootballCallState.EXTRA_TITLE);
        TextView t = text(title != null ? title : "تجمّع الكورة", 26, Color.WHITE, true);
        root.addView(t, lp(ViewGroup.LayoutParams.WRAP_CONTENT, dp(16)));

        String body = src.getStringExtra(FootballCallState.EXTRA_BODY);
        if (body != null && !body.isEmpty()) root.addView(text(body, 18, 0xFFE6F4EA, false), lp(ViewGroup.LayoutParams.WRAP_CONTENT, dp(12)));

        View spacer = new View(this);
        root.addView(spacer, new LinearLayout.LayoutParams(0, 0, 1f));

        root.addView(button("🙋 جاي معكم", 0xFF22C55E, Color.WHITE, "join"), lp(dp(64), dp(0)));
        root.addView(button("😅 مشغول", 0x33FFFFFF, Color.WHITE, "busy"), lp(dp(56), dp(14)));
        TextView open = text("فتح التطبيق", 15, 0xCCFFFFFF, false);
        open.setOnClickListener(v -> proceed("open"));
        root.addView(open, lp(ViewGroup.LayoutParams.WRAP_CONTENT, dp(18)));
        return root;
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(s);
        v.setTextSize(sp);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }

    private Button button(String label, int fill, int fg, String action) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setTextSize(20);
        btn.setTextColor(fg);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setAllCaps(false);
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(32));
        btn.setBackground(d);
        btn.setOnClickListener(v -> proceed(action));
        return btn;
    }

    private LinearLayout.LayoutParams lp(int height, int topMargin) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height);
        p.topMargin = topMargin;
        return p;
    }

    /** يطلب فتح القفل إن كان الجوال مقفلاً، ثم يفتح التطبيق بالإجراء المختار */
    private void proceed(String action) {
        h.removeCallbacksAndMessages(null);
        KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && km.isKeyguardLocked() && Build.VERSION.SDK_INT >= 26) {
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { launch(action); }
                @Override public void onDismissCancelled() { /* بقي مقفلاً: نبقى على الشاشة ليحاول ثانية */ }
                @Override public void onDismissError() { launch(action); }
            });
        } else {
            launch(action);
        }
    }

    private void launch(String action) {
        Intent main = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(FootballCallState.EXTRA_MARK, true)
                .putExtra(FootballCallState.EXTRA_GATHERING, src.getStringExtra(FootballCallState.EXTRA_GATHERING))
                .putExtra(FootballCallState.EXTRA_FIELD, src.getStringExtra(FootballCallState.EXTRA_FIELD))
                .putExtra(FootballCallState.EXTRA_TYPE, src.getStringExtra(FootballCallState.EXTRA_TYPE))
                .putExtra(FootballCallState.EXTRA_ACTION, action);
        startActivity(main);
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        String gid = src.getStringExtra(FootballCallState.EXTRA_GATHERING);
        if (nm != null && gid != null && !gid.isEmpty()) nm.cancel(gid.hashCode());
        finish();
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
