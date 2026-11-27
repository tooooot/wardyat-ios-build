package com.petroshift.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

/**
 * يرسم خانة اليوم بسطرين (ميلادي كبير، هجري صغير) على لون الوردية الفاتح كما في تقويم التطبيق.
 * اليوم الحالي: خانة ممتلئة بلون التمييز ونص أبيض. الإجازة: حلقة حمراء. الأحداث: شرائط أسفل الخانة. العمل الإضافي والناقص: شارتان في الزاويتين.
 * الوردية تُعرف باللون وحده (بلا حرف)، ولها ثيم داكن بألوان أغمق.
 * يُرسم صورة لأن RemoteViews لا تضع شارات وشرائط فوق نص.
 */
final class CalendarCellRenderer {
    static final int W = 112;
    private static final float R = 14;

    // amber-100 / orange-200 / indigo-100 / gray-100 ونصوصها 700/700/700/500 كما في التطبيق
    private static final int[] BG = {0xFFFEF3C7, 0xFFFED7AA, 0xFFE0E7FF, 0xFFF3F4F6};
    private static final int[] FG = {0xFF92400E, 0xFF9A3412, 0xFF3730A3, 0xFF4B5563};
    // الثيم الداكن: خلفيات أغمق ونصوص فاتحة
    private static final int[] BG_DK = {0xFF3B3217, 0xFF4A2D18, 0xFF272B52, 0xFF2B313A};
    private static final int[] FG_DK = {0xFFFCD34D, 0xFFFDBA74, 0xFFA5B4FC, 0xFFB6BDC8};
    private static final int RED = 0xFFDC2626;

    static Bitmap draw(CalendarModel.Cell c, int accent, int bmpH, boolean hijriLine, boolean dark) {
        final int H = bmpH;
        Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        RectF box = new RectF(1, 1, W - 1, H - 1);
        int ti = c.type == 0 ? 3 : WidgetCommon.typeIndex(c.type);

        p.setStyle(Paint.Style.FILL);
        if (c.today) p.setColor(accent);
        else p.setColor(c.type == 0 ? 0x00000000 : (dark ? BG_DK[ti] : BG[ti]));
        cv.drawRoundRect(box, R, R, p);

        // شرائط الأحداث جنباً إلى جنب أسفل الخانة (مقصوصة بالحواف المدورة)
        if (c.strips.length > 0) {
            cv.save();
            Path clip = new Path();
            clip.addRoundRect(box, R, R, Path.Direction.CW);
            cv.clipPath(clip);
            float w = box.width() / c.strips.length;
            for (int i = 0; i < c.strips.length; i++) {
                p.setColor(c.strips[i]);
                cv.drawRect(box.left + i * w, box.bottom - 10, box.left + (i + 1) * w + 0.5f, box.bottom, p);
            }
            cv.restore();
        }

        // الإجازة: حلقة حمراء (لونها دلالي لا لون تمييز)
        if (c.vac) {
            p.setStyle(Paint.Style.STROKE);
            p.setColor(RED);
            p.setStrokeWidth(5);
            cv.drawRoundRect(new RectF(4, 4, W - 4, H - 4), R, R, p);
            p.setStyle(Paint.Style.FILL);
        }

        // الأرقام: كتلة من سطرين مركّزة عمودياً. ts يكبّر النص حين تطول الخانة
        float ts = H > 104 ? Math.min(1.5f, H / 104f) : 1f;
        boolean two = hijriLine && !c.hijri.isEmpty();
        int fg;
        if (c.today) fg = 0xFFFFFFFF;
        else if (c.type == 0) fg = dark ? 0xFFB6BDC8 : 0xFF4B5563;
        else fg = dark ? FG_DK[ti] : FG[ti];
        float big = 44 * ts, small = 25 * ts;
        float block = two ? big * 0.74f + 8 * ts + small * 0.74f : big * 0.74f;
        float top = (H - block) / 2f - (c.strips.length > 0 ? 3 : 0);
        p.setTextAlign(Paint.Align.CENTER);
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize(big);
        p.setColor(fg);
        float baseY = top + big * 0.74f;
        cv.drawText(c.text, W / 2f, baseY, p);
        if (two) {
            p.setTypeface(Typeface.DEFAULT);
            p.setTextSize(small);
            p.setColor(fg);
            p.setAlpha(c.today ? 235 : 215);
            cv.drawText(c.hijri, W / 2f, baseY + 8 * ts + small * 0.74f, p);
            p.setAlpha(255);
        }

        // شارتان: عمل إضافي أعلى اليسار، ناقص أعلى اليمين
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize(24);
        if (!c.ot.isEmpty()) badge(cv, p, "+" + c.ot, 5, 5, c.today ? 0xFF14532D : accent, false);
        if (!c.sh.isEmpty()) badge(cv, p, "−" + c.sh, W - 5, 5, RED, true);
        return bmp;
    }

    private static void badge(Canvas cv, Paint p, String t, float x, float y, int color, boolean rightAligned) {
        p.setTextAlign(Paint.Align.CENTER);
        float w = p.measureText(t) + 14, h = 29;
        float left = rightAligned ? x - w : x;
        p.setColor(color);
        cv.drawRoundRect(new RectF(left, y, left + w, y + h), 9, 9, p);
        p.setColor(0xFFFFFFFF);
        cv.drawText(t, left + w / 2, y + h - 7, p);
    }

    private CalendarCellRenderer() {}
}
