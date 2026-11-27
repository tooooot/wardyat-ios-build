package com.petroshift.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;

/**
 * يرسم خانة اليوم كما يرسمها تقويم التطبيق (CalendarDay.tsx): لون الوردية الفاتح، اليوم الميلادي كبيراً والهجري صغيراً،
 * حلقة اليوم الحالي ونقطته، حلقة الإجازة الحمراء، شرائط الأحداث أسفل الخانة، شارة العمل الإضافي +N وشارة الناقص −N.
 * يُرسم صورة لأن RemoteViews لا تضع شارات وشرائط فوق نص.
 */
final class CalendarCellRenderer {
    static final int W = 112, H = 104; // H الأقصى؛ الارتفاع الفعلي يتبع حجم الويدجت

    // amber-100 / orange-200 / indigo-100 / gray-100، ونصوصها amber-700 / orange-700 / indigo-700 / gray-500 كما في التطبيق
    private static final int[] BG = {0xFFFEF3C7, 0xFFFED7AA, 0xFFE0E7FF, 0xFFF3F4F6};
    private static final int[] FG = {0xFFB45309, 0xFFC2410C, 0xFF4338CA, 0xFF6B7280};
    private static final int RED = 0xFFDC2626;
    private static final String[] LETTER = {"ص", "م", "ل", "ر"};

    static Bitmap draw(CalendarModel.Cell c, int accent) { return draw(c, accent, H, true, true); }

    static Bitmap draw(CalendarModel.Cell c, int accent, int bmpH, boolean letter, boolean hijriLine) {
        Bitmap bmp = Bitmap.createBitmap(W, bmpH, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        // ارتفاع أكبر من التصميم المرجعي (104): نمدّ الرسم عمودياً فقط للخلفية والحلقات، والنص يبقى بنسبته (لا تشوّه)
        final int H = bmpH;
        float ts = H > 104 ? Math.min(1.35f, H / 104f) : 1f;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        RectF box = new RectF(2, 2, W - 2, H - 2);
        int ti = c.type == 0 ? 3 : WidgetCommon.typeIndex(c.type);
        float r = 16;

        p.setStyle(Paint.Style.FILL);
        p.setColor(c.type == 0 ? 0x00000000 : BG[ti]);
        if (c.type != 0) cv.drawRoundRect(box, r, r, p);

        // شرائط الأحداث: عرض متساوٍ جنباً إلى جنب أسفل الخانة (قص بالحواف المدورة)
        if (c.strips.length > 0 && c.type != 0) {
            cv.save();
            android.graphics.Path clip = new android.graphics.Path();
            clip.addRoundRect(box, r, r, android.graphics.Path.Direction.CW);
            cv.clipPath(clip);
            float w = box.width() / c.strips.length;
            for (int i = 0; i < c.strips.length; i++) {
                p.setColor(c.strips[i]);
                cv.drawRect(box.left + i * w, box.bottom - 9, box.left + (i + 1) * w + 0.5f, box.bottom, p);
            }
            cv.restore();
        }

        // حلقات: الإجازة حمراء، واليوم الحالي بلون الثيم
        p.setStyle(Paint.Style.STROKE);
        if (c.vac) { p.setColor(RED); p.setStrokeWidth(5); cv.drawRoundRect(new RectF(4, 4, W - 4, H - 4), r, r, p); }
        if (c.today) { p.setColor(accent); p.setStrokeWidth(5); cv.drawRoundRect(new RectF(c.vac ? 10 : 4, c.vac ? 10 : 4, W - (c.vac ? 10 : 4), H - (c.vac ? 10 : 4)), r, r, p); }

        // الأرقام: ميلادي كبير، هجري صغير، ثم حرف الوردية (ص م ل ر) كما في التطبيق
        p.setStyle(Paint.Style.FILL);
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextAlign(Paint.Align.CENTER);
        int fg = c.today ? accent : (c.type == 0 ? 0xFF6B7280 : FG[ti]);
        p.setColor(fg);
        boolean two = hijriLine && !c.hijri.isEmpty();
        p.setTextSize((two ? 40 : 46) * ts);
        float baseY = two ? (letter ? 38 * ts + (H - 104 * ts) * 0.5f : H * 0.50f) : (H * 0.5f + 16 * ts);
        cv.drawText(c.text, W / 2f, baseY, p);
        if (two) {
            p.setTypeface(Typeface.DEFAULT);
            p.setTextSize(23 * ts);
            p.setAlpha(190);
            cv.drawText(c.hijri, W / 2f, baseY + 27 * ts, p);
            p.setAlpha(255);
        }
        if (c.type != 0 && letter) {
            p.setTypeface(Typeface.DEFAULT);
            p.setTextSize(20 * ts);
            p.setAlpha(150);
            cv.drawText(LETTER[ti], W / 2f, two ? (baseY + 52 * ts) : (baseY + 46 * ts), p);
            p.setAlpha(255);
        }

        // نقطة اليوم أعلى اليمين
        if (c.today) { p.setColor(accent); cv.drawCircle(W - 14, 14, 5, p); }

        // شارات: عمل إضافي أعلى اليسار، ناقص أسفل اليسار فوق الشرائط
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize(20);
        p.setTextAlign(Paint.Align.CENTER);
        if (!c.ot.isEmpty()) badge(cv, p, "+" + c.ot, 6, 6, accent);
        if (!c.sh.isEmpty()) badge(cv, p, "−" + c.sh, 6, H - (c.strips.length > 0 ? 44 : 34), RED);
        return bmp;
    }

    private static void badge(Canvas cv, Paint p, String t, float x, float y, int color) {
        float w = p.measureText(t) + 12, h = 26;
        p.setColor(color);
        cv.drawRoundRect(new RectF(x, y, x + w, y + h), 7, 7, p);
        p.setColor(0xFFFFFFFF);
        cv.drawText(t, x + w / 2, y + h - 6, p);
    }

    private CalendarCellRenderer() {}
}
