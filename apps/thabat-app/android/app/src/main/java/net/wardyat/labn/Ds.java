package net.wardyat.labn;

import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.*;
import android.view.*;
import android.widget.*;

/** نظام تصميم ثبات للتطبيق الأصلي: ألوان، خطوط، أزرار ثلاثية الأبعاد بحركة ضغط، بطاقات، شرائح، أيقونات، شريط علوي وخطوات. */
public final class Ds {
    private Ds() {}
    // ── الألوان (من :root في ثبات) ──
    public static final int BG = Color.parseColor("#FBF3E0"), CARD = Color.parseColor("#FFFBF0"), INK = Color.parseColor("#2B2A33"), MUTE = Color.parseColor("#5E5C66"),
        LINE = Color.parseColor("#E9DDC0"), ACC = Color.parseColor("#E8791B"), ACC_D = Color.parseColor("#B85A0E"), ACC2 = Color.parseColor("#1F9C98"), ACC2_D = Color.parseColor("#157470"),
        ACCSOFT = Color.parseColor("#FDE7CF"), OK = Color.parseColor("#2E9E5B"), OK_D = Color.parseColor("#1F7A44"), BAD = Color.parseColor("#D6453D"), BAD_D = Color.parseColor("#A5312B"),
        DOUBT = Color.parseColor("#8E8C96"), HL = Color.parseColor("#FFE27A");
    public static Typeface NASKH, NASKH_B, READEX, READEX_EN;
    public static void init(Context c) {
        if (NASKH != null) return;
        NASKH = Typeface.createFromAsset(c.getAssets(), "fonts/naskh400.ttf"); NASKH_B = Typeface.createFromAsset(c.getAssets(), "fonts/naskh700.ttf");
        READEX = Typeface.createFromAsset(c.getAssets(), "fonts/readex600ar.ttf"); READEX_EN = Typeface.createFromAsset(c.getAssets(), "fonts/readex600.ttf");
    }
    // ── سلّم الخطوط (sp): واحد فقط للاستعمال ──
    public static final int T_TITLE = 26, T_BTN = 18, T_BODY = 17, T_SMALL = 14, T_TINY = 11, T_READ = 30;
    public static int dp(Context c, float v) { return (int) (v * c.getResources().getDisplayMetrics().density + 0.5f); }

    public static GradientDrawable box(Context c, int fill, int stroke, float radiusDp) {
        GradientDrawable g = new GradientDrawable(); g.setColor(fill); g.setStroke(dp(c, 2), stroke); g.setCornerRadius(dp(c, radiusDp)); return g;
    }

    // ── الأزرار ──
    public enum Kind { PRIMARY, SECONDARY, OK, BAD, TEAL }
    private static LayerDrawable face(Context c, int fill, int shadow, int stroke, boolean pressed, boolean flat) {
        GradientDrawable sh = new GradientDrawable(); sh.setColor(shadow); sh.setCornerRadius(dp(c, 18));
        GradientDrawable top = new GradientDrawable(); top.setColor(fill); top.setCornerRadius(dp(c, 18)); if (stroke != 0) top.setStroke(dp(c, 2), stroke);
        LayerDrawable ld = new LayerDrawable(new Drawable[]{sh, top});
        int d = dp(c, 5);
        ld.setLayerInset(0, 0, d, 0, 0);
        if (flat) ld.setLayerInset(1, 0, d, 0, 0); else if (pressed) ld.setLayerInset(1, 0, dp(c, 4), 0, dp(c, 1)); else ld.setLayerInset(1, 0, 0, 0, d);
        return ld;
    }
    /** زر ثبات: ثلاثي الأبعاد، ينخفض عند اللمس ويرتفع عند الرفع. */
    public static TextView button(Context c, String text, Kind k, View.OnClickListener l) {
        final int fill, shadow, stroke, ink;
        switch (k) {
            case SECONDARY: fill = CARD; shadow = LINE; stroke = LINE; ink = INK; break;
            case OK: fill = OK; shadow = OK_D; stroke = 0; ink = Color.WHITE; break;
            case BAD: fill = BAD; shadow = BAD_D; stroke = 0; ink = Color.WHITE; break;
            case TEAL: fill = ACC2; shadow = ACC2_D; stroke = 0; ink = Color.WHITE; break;
            default: fill = ACC; shadow = ACC_D; stroke = 0; ink = Color.WHITE;
        }
        final Context cc = c;
        final TextView t = new TextView(c);
        t.setText(text); t.setTypeface(READEX); t.setTextSize(T_BTN); t.setTextColor(ink); t.setGravity(Gravity.CENTER); t.setClickable(true); t.setFocusable(true);
        t.setPadding(dp(c, 14), dp(c, 6), dp(c, 14), dp(c, 12)); t.setMinHeight(dp(c, 60)); t.setBackground(face(c, fill, shadow, stroke, false, false));
        t.setOnTouchListener((v, e) -> {
            if (!v.isEnabled()) return false;
            switch (e.getAction()) {
                case MotionEvent.ACTION_DOWN: t.setBackground(face(cc, fill, shadow, stroke, true, false)); t.setPadding(dp(cc, 14), dp(cc, 10), dp(cc, 14), dp(cc, 8)); break;
                case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL: t.setBackground(face(cc, fill, shadow, stroke, false, false)); t.setPadding(dp(cc, 14), dp(cc, 6), dp(cc, 14), dp(cc, 12)); break;
            }
            return false;
        });
        t.setOnClickListener(l);
        return t;
    }
    public static void disable(TextView b, boolean off) { b.setEnabled(!off); b.setAlpha(off ? 0.45f : 1f); }
    public static LinearLayout.LayoutParams weight(Context c) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f); p.setMargins(dp(c, 4), 0, dp(c, 4), 0); return p; }

    // ── الشريحة (chip) ──
    public static TextView chip(Context c, String text, boolean selected, View.OnClickListener l) {
        TextView t = new TextView(c); t.setText(text); t.setTypeface(READEX); t.setTextSize(T_BODY); t.setGravity(Gravity.CENTER);
        t.setPadding(dp(c, 16), dp(c, 7), dp(c, 16), dp(c, 7)); setChip(t, selected); if (l != null) t.setOnClickListener(l); return t;
    }
    public static void setChip(TextView t, boolean selected) {
        Context c = t.getContext(); t.setTextColor(selected ? Color.WHITE : INK); t.setBackground(box(c, selected ? ACC : CARD, selected ? ACC : LINE, 999));
    }

    // ── البطاقة ──
    public static LinearLayout card(Context c) {
        LinearLayout l = new LinearLayout(c); l.setOrientation(LinearLayout.VERTICAL); l.setBackground(box(c, CARD, LINE, 24)); l.setPadding(dp(c, 20), dp(c, 18), dp(c, 20), dp(c, 18)); return l;
    }
    public static TextView title(Context c, String s) { TextView t = new TextView(c); t.setText(s); t.setTypeface(NASKH_B); t.setTextSize(T_TITLE); t.setTextColor(INK); t.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); return t; }
    public static TextView label(Context c, String s, boolean muted) { TextView t = new TextView(c); t.setText(s); t.setTypeface(READEX); t.setTextSize(T_BODY); t.setTextColor(muted ? MUTE : INK); t.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); return t; }

    // ── الأيقونات (مرسومة، لا رموز نصية) ──
    public enum Icon { BACK, CLOSE, MIC, SPEAKER, CHECK, LOCK, STAR, HOME, SETTINGS, BOOK, PLAY, REFRESH }
    private static final class IconDrawable extends Drawable {
        final Icon ic; final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        IconDrawable(Icon ic, int color) { this.ic = ic; p.setColor(color); p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND); }
        @Override public void draw(Canvas cv) {
            Rect b = getBounds(); float s = Math.min(b.width(), b.height()); cv.save(); cv.translate(b.left, b.top); cv.scale(s / 24f, s / 24f);
            p.setStrokeWidth(2.2f); Path q = new Path();
            switch (ic) {
                case BACK: q.moveTo(15, 5); q.lineTo(8, 12); q.lineTo(15, 19); cv.drawPath(q, p); break;
                case CLOSE: cv.drawLine(6, 6, 18, 18, p); cv.drawLine(18, 6, 6, 18, p); break;
                case CHECK: q.moveTo(5, 12.5f); q.lineTo(10, 17.5f); q.lineTo(19, 7); cv.drawPath(q, p); break;
                case PLAY: p.setStyle(Paint.Style.FILL); q.moveTo(8, 5); q.lineTo(19, 12); q.lineTo(8, 19); q.close(); cv.drawPath(q, p); break;
                case MIC: cv.drawRoundRect(new RectF(9, 3, 15, 14), 3, 3, p); q.moveTo(5.5f, 11); q.cubicTo(5.5f, 17, 18.5f, 17, 18.5f, 11); cv.drawPath(q, p); cv.drawLine(12, 17, 12, 21, p); cv.drawLine(9, 21, 15, 21, p); break;
                case SPEAKER: q.moveTo(4, 9.5f); q.lineTo(8, 9.5f); q.lineTo(13, 5); q.lineTo(13, 19); q.lineTo(8, 14.5f); q.lineTo(4, 14.5f); q.close(); cv.drawPath(q, p); cv.drawArc(new RectF(11, 8, 19, 16), -50, 100, false, p); cv.drawArc(new RectF(9, 5, 22, 19), -50, 100, false, p); break;
                case LOCK: cv.drawRoundRect(new RectF(6, 11, 18, 21), 2.5f, 2.5f, p); q.moveTo(8.5f, 11); q.lineTo(8.5f, 8); q.cubicTo(8.5f, 2.5f, 15.5f, 2.5f, 15.5f, 8); q.lineTo(15.5f, 11); cv.drawPath(q, p); break;
                case STAR: p.setStyle(Paint.Style.FILL); for (int i = 0; i < 10; i++) { double a = -Math.PI / 2 + i * Math.PI / 5; float r = i % 2 == 0 ? 10 : 4.2f; float x = (float) (12 + r * Math.cos(a)), y = (float) (12.5 + r * Math.sin(a)); if (i == 0) q.moveTo(x, y); else q.lineTo(x, y); } q.close(); cv.drawPath(q, p); break;
                case HOME: q.moveTo(4, 11); q.lineTo(12, 4); q.lineTo(20, 11); q.lineTo(20, 20); q.lineTo(4, 20); q.close(); cv.drawPath(q, p); cv.drawRect(10, 14, 14, 20, p); break;
                case SETTINGS: cv.drawCircle(12, 12, 3.2f, p); for (int i = 0; i < 8; i++) { double a = i * Math.PI / 4; cv.drawLine((float) (12 + 6.5 * Math.cos(a)), (float) (12 + 6.5 * Math.sin(a)), (float) (12 + 9 * Math.cos(a)), (float) (12 + 9 * Math.sin(a)), p); } break;
                case BOOK: q.moveTo(12, 6); q.cubicTo(9, 4, 6, 4, 3.5f, 5); q.lineTo(3.5f, 19); q.cubicTo(6, 18, 9, 18, 12, 20); q.cubicTo(15, 18, 18, 18, 20.5f, 19); q.lineTo(20.5f, 5); q.cubicTo(18, 4, 15, 4, 12, 6); q.close(); cv.drawPath(q, p); cv.drawLine(12, 6, 12, 20, p); break;
                case REFRESH: cv.drawArc(new RectF(5, 5, 19, 19), -40, 280, false, p); q.moveTo(17.5f, 2.5f); q.lineTo(18.5f, 7.5f); q.lineTo(13.5f, 8.5f); cv.drawPath(q, p); break;
            }
            cv.restore();
        }
        @Override public void setAlpha(int a) { p.setAlpha(a); } @Override public void setColorFilter(ColorFilter f) { p.setColorFilter(f); } @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
    public static ImageView icon(Context c, Icon ic, int sizeDp, int color) { ImageView v = new ImageView(c); v.setImageDrawable(new IconDrawable(ic, color)); v.setLayoutParams(new ViewGroup.LayoutParams(dp(c, sizeDp), dp(c, sizeDp))); return v; }

    /** زر مربّع بأيقونة (الخروج/الرجوع) كما في ثبات: بطاقة 48dp بحدّ وزوايا 14. */
    public static FrameLayout iconButton(Context c, Icon ic, View.OnClickListener l) {
        FrameLayout f = new FrameLayout(c); f.setBackground(box(c, CARD, LINE, 14)); f.setClickable(true); f.setOnClickListener(l);
        ImageView i = icon(c, ic, 22, INK); FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(dp(c, 22), dp(c, 22), Gravity.CENTER); f.addView(i, p);
        f.setOnTouchListener((v, e) -> { if (e.getAction() == MotionEvent.ACTION_DOWN) v.setAlpha(0.6f); else if (e.getAction() == MotionEvent.ACTION_UP || e.getAction() == MotionEvent.ACTION_CANCEL) v.setAlpha(1f); return false; });
        return f;
    }

    // ── الخطوات ──
    public static LinearLayout steps(Context c, int n) {
        LinearLayout s = new LinearLayout(c); s.setGravity(Gravity.CENTER);
        for (int i = 0; i < n; i++) { View b = new View(c); b.setBackground(box(c, LINE, LINE, 6)); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(c, 10), 1f); p.setMargins(dp(c, 3), 0, dp(c, 3), 0); s.addView(b, p); }
        return s;
    }
    public static void setSteps(LinearLayout s, int done, boolean active) {
        Context c = s.getContext();
        for (int i = 0; i < s.getChildCount(); i++) { int col = i < done ? ACC : (i == done && active ? ACC2 : LINE); s.getChildAt(i).setBackground(box(c, col, col, 6)); }
    }
    /** الشريط العلوي: [أيقونة] [خطوات] [عنصر أيمن اختياري]. */
    public static LinearLayout topBar(Context c, Icon lead, View.OnClickListener onLead, LinearLayout steps, View trailing) {
        LinearLayout top = new LinearLayout(c); top.setOrientation(LinearLayout.HORIZONTAL); top.setGravity(Gravity.CENTER_VERTICAL); top.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        top.addView(iconButton(c, lead, onLead), new LinearLayout.LayoutParams(dp(c, 48), dp(c, 48)));
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f); sp.setMargins(dp(c, 12), 0, dp(c, 12), 0); top.addView(steps != null ? steps : new android.widget.Space(c), sp);   // View عادي بلا خطوات كان يملأ ارتفاع الشاشة كله
        if (trailing != null) top.addView(trailing); else top.addView(new View(c), new LinearLayout.LayoutParams(dp(c, 48), dp(c, 48)));
        return top;
    }
    /** شريط الأخبار: سطر واحد، إشارة «نسمعك». */
    public static TextView ticker(Context c) {
        TextView t = new TextView(c); t.setTextSize(T_SMALL + 2); t.setTypeface(READEX); t.setTextColor(MUTE); t.setSingleLine(true); t.setEllipsize(android.text.TextUtils.TruncateAt.START);
        t.setGravity(Gravity.CENTER_VERTICAL | Gravity.START); t.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); t.setPadding(dp(c, 16), 0, dp(c, 16), 0); t.setBackground(box(c, CARD, LINE, 999)); return t;
    }
}
