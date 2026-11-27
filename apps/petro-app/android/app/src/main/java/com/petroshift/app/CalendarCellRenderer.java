package com.petroshift.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

/**
 * يرسم خانة اليوم كما يرسمها CalendarDay.tsx في التطبيق (بنسب خانته 46px مضروبة في 112/46):
 * اليوم الميلادي 16px عريض، الهجري 9px بشفافية 60%، حرف الوردية 8px بشفافية 50%، شرائط الأحداث h-1.5 أسفل،
 * شارة العمل الإضافي +N أعلى اليسار بلون التمييز، شارة الناقص −N أسفل اليسار حمراء، حلقة اليوم الحالي مع نقطته، حلقة الإجازة الحمراء.
 * صورة لأن RemoteViews لا تضع شارات وشرائط فوق نص. الخط Tajawal نفسه.
 */
final class CalendarCellRenderer {
    static final int W = 112;
    private static final float S = 112f / 46f;
    private static final String[] LETTER = {"ص", "م", "ل", "ر"};

    static Bitmap draw(CalendarModel.Cell c, AppTokens tk, Typeface bold, Typeface regular, int bmpH, boolean hijriLine, boolean letterLine) {
        final int H = bmpH;
        Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        final float R = 8 * S * 0.62f;
        int ti = c.type == 0 ? 3 : WidgetCommon.typeIndex(c.type);
        boolean hasType = c.type != 0;

        // حلقات: اليوم الحالي (لون التمييز مع فاصل بلون الخلفية) والإجازة (حمراء) — الإجازة تغلب كما في CSS
        float inset = 0;
        if (c.vac || c.today) {
            int ring = c.vac ? tk.destructive : tk.primary;
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(2 * S * 0.62f);
            p.setColor(ring);
            float h = p.getStrokeWidth() / 2f;
            cv.drawRoundRect(new RectF(h, h, W - h, H - h), R, R, p);
            inset = p.getStrokeWidth() + (c.today && !c.vac ? 1 * S * 0.62f : 0);
            if (c.today && !c.vac) {
                // فاصل (ring-offset-1) بلون خلفية الشبكة بين الحلقة والخانة
                p.setStyle(Paint.Style.STROKE);
                p.setColor(tk.background);
                p.setStrokeWidth(1 * S * 0.62f);
                float o = 2 * S * 0.62f + p.getStrokeWidth() / 2f;
                cv.drawRoundRect(new RectF(o, o, W - o, H - o), R, R, p);
            }
        }
        RectF box = new RectF(inset, inset, W - inset, H - inset);
        p.setStyle(Paint.Style.FILL);
        p.setColor(hasType ? tk.cellBg[ti] : 0x00000000);
        cv.drawRoundRect(box, R, R, p);

        // شرائط الأحداث جنباً إلى جنب (h-1.5 = 6px من 46)، مقصوصة بحواف الخانة
        if (c.strips.length > 0) {
            cv.save();
            Path clip = new Path();
            clip.addRoundRect(box, R, R, Path.Direction.CW);
            cv.clipPath(clip);
            float w = box.width() / c.strips.length, hh = 6 * S * 0.62f;
            for (int i = 0; i < c.strips.length; i++) {
                p.setColor(c.strips[i]);
                cv.drawRect(box.left + i * w, box.bottom - hh, box.left + (i + 1) * w + 0.5f, box.bottom, p);
            }
            cv.restore();
        }

        // الأسطر الثلاثة بـleading-none، مركّزة عمودياً في الخانة
        int fg = c.today ? tk.primary : (hasType ? tk.cellFg[ti] : tk.muted);
        float big = 16 * S, mid = 9 * S, low = 8 * S;
        boolean two = hijriLine && !c.hijri.isEmpty();
        boolean three = two && letterLine && hasType;
        float block = big + (two ? mid : 0) + (three ? low : 0);
        float top = (H - block) / 2f - (c.strips.length > 0 ? 3 : 0);
        p.setTextAlign(Paint.Align.CENTER);
        p.setTypeface(bold);
        p.setTextSize(big);
        p.setColor(fg);
        cv.drawText(c.text, W / 2f, top + big * 0.85f, p);
        if (two) {
            p.setTypeface(regular);
            p.setTextSize(mid);
            p.setColor(fg);
            p.setAlpha(153);
            cv.drawText(c.hijri, W / 2f, top + big + mid * 0.85f, p);
            if (three) {
                p.setTextSize(low);
                p.setAlpha(128);
                cv.drawText(LETTER[ti], W / 2f, top + big + mid + low * 0.85f, p);
            }
            p.setAlpha(255);
        }

        // نقطة اليوم الحالي أعلى اليمين
        if (c.today) { p.setColor(tk.primary); cv.drawCircle(W - 4 * S * 0.62f - 7, 4 * S * 0.62f + 7, 7, p); }

        // شارتان: عمل إضافي أعلى اليسار، ناقص أسفل اليسار
        p.setTypeface(bold);
        p.setTextSize(8 * S);
        if (!c.ot.isEmpty()) badge(cv, p, "+" + c.ot, 2 * S * 0.62f + inset * 0.3f, 2 * S * 0.62f + inset * 0.3f, tk.primary);
        if (!c.sh.isEmpty()) badge(cv, p, "−" + c.sh, 2 * S * 0.62f + inset * 0.3f, H - 2 * S * 0.62f - inset * 0.3f - 11 * S * 0.8f, tk.destructive);
        return bmp;
    }

    /** خانة فارغة (قبل أول الشهر وبعد آخره): بلاطة باهتة كما في التطبيق (bg-muted/20) بدل فراغ */
    static Bitmap empty(AppTokens tk, int bmpH) {
        Bitmap bmp = Bitmap.createBitmap(W, bmpH, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(tk.dark ? 0x40292C3D : 0x99E9EEF2);
        cv.drawRoundRect(new RectF(1, 1, W - 1, bmpH - 1), 8 * S * 0.62f, 8 * S * 0.62f, p);
        return bmp;
    }


    /** خانة «الأسبوع بالحروف» (ورديتي 4×2 خيار ب، والشريط 4×1 خيار و): اسم اليوم (اختياري) + رقمه (اختياري) + حرف الوردية؛ اليوم بحلقة التمييز */
    static Bitmap week(String type, String wd, String day, boolean today, boolean past, boolean full, AppTokens tk, Typeface bold, Typeface regular) {
        final int w = W, h = full ? 150 : 130;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        boolean has = type != null && !type.isEmpty();
        int ti = has ? WidgetCommon.typeIndex(type.charAt(0)) : 3;
        float r = 8 * S * 0.62f, ins = today ? 4 : 0;
        if (today) {
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5); p.setColor(tk.primary);
            cv.drawRoundRect(new RectF(2.5f, 2.5f, w - 2.5f, h - 2.5f), r, r, p);
        }
        p.setStyle(Paint.Style.FILL);
        p.setColor(has ? tk.cellBg[ti] : (tk.dark ? 0x40292C3D : 0x99E9EEF2));
        RectF box = new RectF(ins + 3, ins + 3, w - ins - 3, h - ins - 3);
        cv.drawRoundRect(box, r, r, p);
        int fg = has ? tk.cellFg[ti] : tk.muted;
        int alpha = past && !today ? 170 : 255;
        p.setTextAlign(Paint.Align.CENTER);
        float cx = w / 2f;
        if (full) {
            p.setTypeface(regular); p.setTextSize(24); p.setColor(fg); p.setAlpha((int) (alpha * 0.7f));
            cv.drawText(wd, cx, 34, p);
            p.setTypeface(bold); p.setTextSize(52); p.setColor(fg); p.setAlpha(alpha);
            cv.drawText(day, cx, 90, p);
            p.setTextSize(30); p.setAlpha((int) (alpha * 0.85f));
            cv.drawText(has ? LETTER[ti] : "", cx, 130, p);
        } else {
            p.setTypeface(bold); p.setTextSize(today ? 78 : 64); p.setColor(fg); p.setAlpha(alpha);
            cv.drawText(has ? LETTER[ti] : "·", cx, h / 2f + (today ? 27 : 22), p);
        }
        return bmp;
    }

    private static void badge(Canvas cv, Paint p, String t, float x, float y, int color) {
        p.setTextAlign(Paint.Align.CENTER);
        float w = p.measureText(t) + 8 * 1.6f, h = 11 * S * 0.8f;
        p.setColor(color);
        cv.drawRoundRect(new RectF(x, y, x + w, y + h), 7, 7, p);
        p.setColor(0xFFFFFFFF);
        cv.drawText(t, x + w / 2, y + h - 5, p);
    }

    private CalendarCellRenderer() {}
}
