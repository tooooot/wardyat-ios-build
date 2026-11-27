package com.petroshift.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.content.Intent;
import android.graphics.Bitmap;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;

/** مشترك بين ويدجت الوردية (4×2) والشريط (4×1) والتقويم (4×4): البيانات، الثيم، منتصف الليل. */
final class WidgetCommon {
    static final String PREFS = "petro_widget";
    static final String KEY_DATA = "data";
    static final String KEY_CAL = "cal";
    static final String KEY_THEME = "theme";
    static final String KEY_TOP = "top";
    static final String KEY_OFFSET = "cal_offset";
    static final String ACTION_MIDNIGHT = "com.petroshift.app.WIDGET_MIDNIGHT";

    static final int[] CELL_IDS = {R.id.wc0, R.id.wc1, R.id.wc2, R.id.wc3, R.id.wc4, R.id.wc5, R.id.wc6};
    // [نوع][حالة: ماضٍ، الآن، قادم]
    static final int[][] CELL_BG = {
        {R.drawable.wcell_morning_past, R.drawable.wcell_morning_now, R.drawable.wcell_morning_future},
        {R.drawable.wcell_afternoon_past, R.drawable.wcell_afternoon_now, R.drawable.wcell_afternoon_future},
        {R.drawable.wcell_night_past, R.drawable.wcell_night_now, R.drawable.wcell_night_future},
        {R.drawable.wcell_off_past, R.drawable.wcell_off_now, R.drawable.wcell_off_future},
    };

    static int typeIndex(char t) {
        switch (t) { case 'm': return 0; case 'a': return 1; case 'n': return 2; default: return 3; }
    }

    static String todayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().getTime());
    }

    static SharedPreferences prefs(Context ctx) { return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static WidgetTheme theme(Context ctx) { return WidgetTheme.byId(prefs(ctx).getString(KEY_THEME, "petro")); }

    static PendingIntent openApp(Context ctx) {
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** يملأ خانات الأيام (7) وعناوين الوردية بالثيم المختار. withProgress/withNext لاختلاف التخطيطات. */
    static RemoteViews buildShift(Context ctx, int layout, boolean full) {
        SharedPreferences sp = prefs(ctx);
        WidgetTheme th = theme(ctx);
        AppTokens tk = AppTokens.of(th);
        WidgetModel.State s = WidgetModel.render(sp.getString(KEY_DATA, null), todayKey());
        RemoteViews v = new RemoteViews(ctx.getPackageName(), layout);
        v.setInt(R.id.widget_root, "setBackgroundResource", tk.bgRes);
        v.setTextViewText(R.id.w_title, s.title);
        v.setTextColor(R.id.w_title, tk.fg);
        v.setTextViewText(R.id.w_remaining, s.remaining);
        v.setTextColor(R.id.w_remaining, full ? tk.fg : tk.muted);
        String top = sp.getString(KEY_TOP, null);
        if (full) {
            v.setTextViewText(R.id.w_title, s.stale ? s.title : s.title + " · " + s.progress);
            v.setTextViewText(R.id.w_progress, s.stale ? "" : "الراتب · " + TopModel.label(TopModel.nextDays(top, 's', todayKey())));
            v.setTextColor(R.id.w_progress, tk.salary);
            v.setTextViewText(R.id.w_remaining, s.next);
            v.setTextColor(R.id.w_remaining, tk.muted);
        } else if (!s.stale) {
            v.setTextViewText(R.id.w_remaining, s.progress.replace("اليوم ","").replace(" من ", "/") + " · الراتب " + TopModel.label(TopModel.nextDays(top, 's', todayKey())));
        }
        v.setViewVisibility(R.id.w_cells, s.stale ? View.GONE : View.VISIBLE);
        // الأسبوع بالحروف: ثلاثة أيام قبل اليوم وثلاثة بعده من بيانات التقويم
        java.util.Map<String, CalendarModel.Rec> map = CalendarModel.parse(sp.getString(KEY_CAL, null));
        android.graphics.Typeface bold = font(ctx, R.font.tajawal_bold, android.graphics.Typeface.DEFAULT_BOLD);
        android.graphics.Typeface regular = font(ctx, R.font.tajawal_regular, android.graphics.Typeface.DEFAULT);
        java.util.Calendar base = java.util.Calendar.getInstance(java.util.Locale.US);
        String[] tk0 = todayKey().split("-");
        base.clear();
        base.set(Integer.parseInt(tk0[0]), Integer.parseInt(tk0[1]) - 1, Integer.parseInt(tk0[2]), 12, 0, 0);
        for (int i = 0; i < CELL_IDS.length; i++) {
            java.util.Calendar d = (java.util.Calendar) base.clone();
            d.add(java.util.Calendar.DAY_OF_MONTH, i - 3);
            CalendarModel.Rec r = map.get(CalendarModel.key(d));
            String type = r == null ? "" : String.valueOf(r.type);
            if (i == 3 && type.isEmpty() && !s.stale) type = String.valueOf(s.type);
            String wd = CalendarModel.WEEKDAYS[d.get(java.util.Calendar.DAY_OF_WEEK) - 1];
            v.setViewVisibility(CELL_IDS[i], View.VISIBLE);
            v.setImageViewBitmap(CELL_IDS[i], CalendarCellRenderer.week(type, wd, String.valueOf(d.get(java.util.Calendar.DAY_OF_MONTH)), i == 3, i < 3, full, tk, bold, regular));
        }
        v.setOnClickPendingIntent(R.id.widget_root, openApp(ctx));
        return v;
    }

    static final int[] CAL_IDS = new int[CalendarModel.CELLS];
    static final int[] ROW_IDS = {R.id.w_row0, R.id.w_row1, R.id.w_row2, R.id.w_row3, R.id.w_row4, R.id.w_row5};
    static final int[] PC_IDS = {R.id.pc0, R.id.pc1, R.id.pc2, R.id.pc3, R.id.pc4, R.id.pc5, R.id.pc6};
    static final int[] WD_IDS = {R.id.cw0, R.id.cw1, R.id.cw2, R.id.cw3, R.id.cw4, R.id.cw5, R.id.cw6};
    static final int[] LEGEND_IDS = {R.id.lg0, R.id.lg1, R.id.lg2, R.id.lg3};
    static {
        int[] ids = {
            R.id.c0, R.id.c1, R.id.c2, R.id.c3, R.id.c4, R.id.c5, R.id.c6, R.id.c7, R.id.c8, R.id.c9,
            R.id.c10, R.id.c11, R.id.c12, R.id.c13, R.id.c14, R.id.c15, R.id.c16, R.id.c17, R.id.c18, R.id.c19,
            R.id.c20, R.id.c21, R.id.c22, R.id.c23, R.id.c24, R.id.c25, R.id.c26, R.id.c27, R.id.c28, R.id.c29,
            R.id.c30, R.id.c31, R.id.c32, R.id.c33, R.id.c34, R.id.c35, R.id.c36, R.id.c37, R.id.c38, R.id.c39,
            R.id.c40, R.id.c41};
        System.arraycopy(ids, 0, CAL_IDS, 0, ids.length);
    }

    static int calOffset(Context ctx) {
        return Math.max(CalendarModel.MIN_OFFSET, Math.min(CalendarModel.MAX_OFFSET, prefs(ctx).getInt(KEY_OFFSET, 0)));
    }

    /** يرسم ويدجت التقويم؛ عند أي خطأ يعرض سببه على الويدجت نفسه بدل أن يجمد صامتاً (للتشخيص) */
    static RemoteViews buildCalendar(Context ctx) { return buildCalendar(ctx, 0); }

    /** حجم الويدجت بوحدات dp (عرض/ارتفاع للوضع العمودي)، أو قيمة افتراضية كبيرة إن لم يُعرف */
    /** للاختبار فقط: يفرض حجماً (w,h بـdp) بدل حجم الويدجت الفعلي */
    static int[] sizeOverride;

    static int[] sizeDp(Context ctx, int widgetId) {
        if (sizeOverride != null) return sizeOverride;
        int w = 340, h = 500;
        if (widgetId != 0) {
            try {
                android.os.Bundle o = AppWidgetManager.getInstance(ctx).getAppWidgetOptions(widgetId);
                int ow = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), oh = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
                if (ow > 0) w = ow;
                if (oh > 0) h = oh;
            } catch (RuntimeException ignored) { /* نبقى على الافتراضي */ }
        }
        return new int[]{w, h};
    }

    static RemoteViews buildCalendar(Context ctx, int widgetId) {
        try {
            return buildCalendarInner(ctx, widgetId);
        } catch (Throwable t) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.calendar_widget);
            v.setTextViewText(R.id.w_title, "خطأ في التقويم: " + t.getClass().getSimpleName() + " " + String.valueOf(t.getMessage()));
            v.setOnClickPendingIntent(R.id.w_title, openApp(ctx));
            return v;
        }
    }

    private static RemoteViews buildCalendarInner(Context ctx, int widgetId) {
        int[] dp = sizeDp(ctx, widgetId);
        SharedPreferences sp = prefs(ctx);
        WidgetTheme th = theme(ctx);
        AppTokens tk = AppTokens.of(th);
        int off = calOffset(ctx);
        CalendarModel.State s = CalendarModel.render(sp.getString(KEY_CAL, null), todayKey(), off);
        CalendarModel.Plan plan = CalendarModel.plan(dp[0], dp[1], s.rows);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.calendar_widget);
        v.setInt(R.id.widget_root, "setBackgroundResource", tk.bgRes);
        for (int r = 0; r < 6; r++) v.setViewVisibility(ROW_IDS[r], r < s.rows ? View.VISIBLE : View.GONE);

        // شريط العدّاد (HomeCountdownStrip): الراتب، كعب الشيك، واليوم بالتاريخين
        String top = sp.getString(KEY_TOP, null);
        v.setViewVisibility(R.id.w_strip, plan.strip ? View.VISIBLE : View.GONE);
        v.setInt(R.id.w_strip, "setBackgroundResource", tk.stripRes);
        for (int id : new int[]{R.id.st1_box, R.id.st2_box}) {
            v.setInt(id, "setBackgroundResource", tk.stripCellRes);
            v.setOnClickPendingIntent(id, openApp(ctx));
        }
        v.setImageViewResource(R.id.ic1, R.drawable.ic_wallet);
        v.setImageViewResource(R.id.ic2, R.drawable.ic_stub);
        for (int id : new int[]{R.id.ic1, R.id.ic2}) v.setInt(id, "setColorFilter", tk.salary);
        v.setTextViewText(R.id.st1_lbl, "الراتب");
        v.setTextViewText(R.id.st1_val, TopModel.label(TopModel.nextDays(top, 's', todayKey())));
        v.setTextViewText(R.id.st2_lbl, "كعب الشيك");
        v.setTextViewText(R.id.st2_val, TopModel.label(TopModel.nextDays(top, 'k', todayKey())));
        for (int id : new int[]{R.id.st1_lbl, R.id.st2_lbl}) v.setTextColor(id, tk.muted);
        for (int id : new int[]{R.id.st1_val, R.id.st2_val}) v.setTextColor(id, tk.fg);

        // لا بيانات (تطبيق جديد لم يُفتح بعد): نقول للمستخدم ما يفعل بدل أن يبدو الويدجت جامداً
        boolean stale = !s.hasData || s.hDay.isEmpty();
        v.setViewVisibility(R.id.w_stale, stale ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.w_stale, "افتح التطبيق مرة لتحديث التقويم");
        if (stale) v.setOnClickPendingIntent(R.id.w_stale, openApp(ctx));

        // بطاقة التقويم (Calendar.tsx): شريط أخضر بالشهر والهجري، أيام الأسبوع، الشبكة
        v.setInt(R.id.w_card, "setBackgroundResource", tk.cardRes);
        v.setInt(R.id.w_band, "setBackgroundResource", tk.bandRes);
        v.setInt(R.id.w_wd, "setBackgroundResource", tk.wdRes);
        v.setInt(R.id.w_grid, "setBackgroundResource", tk.gridRes);
        v.setTextViewText(R.id.w_title, s.title);
        v.setTextViewText(R.id.w_hijri, s.dateLine.replace(" هـ", ""));
        v.setViewVisibility(R.id.w_hijri, s.dateLine.isEmpty() ? View.GONE : View.VISIBLE);
        v.setInt(R.id.w_prev, "setImageAlpha", s.canPrev ? 255 : 90);
        v.setInt(R.id.w_next, "setImageAlpha", s.canNext ? 255 : 90);
        for (int i = 0; i < 7; i++) {
            v.setTextViewText(WD_IDS[i], CalendarModel.WEEKDAYS[i]);
            v.setTextColor(WD_IDS[i], tk.muted);
        }

        android.graphics.Typeface bold = font(ctx, R.font.tajawal_bold, android.graphics.Typeface.DEFAULT_BOLD);
        android.graphics.Typeface regular = font(ctx, R.font.tajawal_regular, android.graphics.Typeface.DEFAULT);
        for (int i = 0; i < CalendarModel.CELLS; i++) {
            CalendarModel.Cell c = s.cells[i];
            int id = CAL_IDS[i];
            if (!c.inMonth) {
                v.setImageViewBitmap(id, CalendarCellRenderer.empty(tk, plan.cellH));
                v.setCharSequence(id, "setContentDescription", null);
                continue;
            }
            // الخانة تُرسم كما في تقويم التطبيق، والضغط عليها يفتح ورقة اليوم نفسها
            v.setImageViewBitmap(id, CalendarCellRenderer.draw(c, tk, bold, regular, plan.cellH, plan.hijri, plan.letter));
            v.setCharSequence(id, "setContentDescription", c.text + (c.hijri.isEmpty() ? "" : " — " + c.hijri));
            v.setOnClickPendingIntent(id, dayIntent(ctx, c.key, i));
        }

        // وسيلة الإيضاح (ShiftsLegendBar): حرف واسم بلون الوردية
        String[][] lg = {{"ص", "دوام صبح"}, {"م", "دوام العصر"}, {"ل", "دوام ليل"}, {"ر", "راحة"}};
        v.setViewVisibility(R.id.w_legend, plan.legend ? View.VISIBLE : View.GONE);
        for (int i = 0; i < 4; i++) {
            android.text.SpannableString sp2 = new android.text.SpannableString(lg[i][0] + "  " + lg[i][1]);
            sp2.setSpan(new android.text.style.RelativeSizeSpan(1.15f), 0, 1, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            v.setTextViewText(LEGEND_IDS[i], sp2);
            v.setTextColor(LEGEND_IDS[i], tk.legendFg[i]);
            v.setInt(LEGEND_IDS[i], "setBackgroundResource", tk.pillRes[i]);
        }
        // بطاقة اليوم: وردية اليوم وتقدمها والتي بعدها (تملأ المساحة الفائضة بدل فراغ)
        v.setViewVisibility(R.id.w_panel, plan.panel ? View.VISIBLE : View.GONE);
        if (plan.panel) {
            WidgetModel.State day = WidgetModel.render(sp.getString(KEY_DATA, null), todayKey());
            v.setInt(R.id.w_panel, "setBackgroundResource", tk.cardRes);
            v.setInt(R.id.pn_dot, "setColorFilter", day.stale ? tk.muted : tk.cellFg[typeIndex(day.type)]);
            v.setTextViewText(R.id.pn_title, day.title);
            v.setTextViewText(R.id.pn_sub, day.stale ? "" : day.progress + " · " + day.remaining);
            v.setTextViewText(R.id.pn_next, day.next);
            v.setTextColor(R.id.pn_title, tk.fg);
            v.setTextColor(R.id.pn_sub, tk.muted);
            v.setTextColor(R.id.pn_next, tk.muted);
            v.setOnClickPendingIntent(R.id.w_panel, openApp(ctx));
            // الأيام السبعة القادمة بلون وردية كل يوم (من بيانات ويدجت الوردية)
            v.setViewVisibility(R.id.pn_chips, plan.chips && !day.stale ? View.VISIBLE : View.GONE);
            if (plan.chips && !day.stale) {
                int ti = typeIndex(day.type);
                for (int i = 0; i < PC_IDS.length; i++) {
                    if (i < day.cellCount) {
                        v.setViewVisibility(PC_IDS[i], View.VISIBLE);
                        v.setTextViewText(PC_IDS[i], day.cellText[i]);
                        v.setInt(PC_IDS[i], "setBackgroundResource", CELL_BG[ti][day.cellState[i]]);
                        v.setTextColor(PC_IDS[i], th.cellText[day.cellState[i]]);
                    } else v.setViewVisibility(PC_IDS[i], View.INVISIBLE);
                }
            }
        }
        v.setOnClickPendingIntent(R.id.w_titlebox, openApp(ctx));
        v.setOnClickPendingIntent(R.id.w_prev, navIntent(ctx, -1));
        v.setOnClickPendingIntent(R.id.w_next, navIntent(ctx, +1));
        return v;
    }

    private static android.graphics.Typeface font(Context ctx, int resId, android.graphics.Typeface fallback) {
        try {
            android.graphics.Typeface t = androidx.core.content.res.ResourcesCompat.getFont(ctx, resId);
            return t != null ? t : fallback;
        } catch (RuntimeException e) { return fallback; }
    }

    /** يفتح التطبيق على ورقة اليوم المضغوط؛ data فريدة لكل يوم حتى لا تُدمج النيّات */
    static PendingIntent dayIntent(Context ctx, String key, int slot) {
        Intent i = new Intent(ctx, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(android.net.Uri.parse("petro://day/" + key))
            .putExtra(WidgetDayState.EXTRA_DAY, key)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, 100 + slot, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static PendingIntent navIntent(Context ctx, int delta) {
        Intent i = new Intent(ctx, CalendarWidgetProvider.class).setAction(CalendarWidgetProvider.ACTION_NAV).putExtra("delta", delta);
        return PendingIntent.getBroadcast(ctx, delta > 0 ? 10 : 11, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void updateAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        for (int id : mgr.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetProvider.class)))
            mgr.updateAppWidget(id, buildShift(ctx, R.layout.shift_widget, true));
        for (int id : mgr.getAppWidgetIds(new ComponentName(ctx, ShiftStripWidgetProvider.class)))
            mgr.updateAppWidget(id, buildShift(ctx, R.layout.shift_strip_widget, false));
        for (Class<?> k : new Class<?>[]{CalendarWidgetProvider.class, CalendarBigWidgetProvider.class})
            for (int id : mgr.getAppWidgetIds(new ComponentName(ctx, k)))
                mgr.updateAppWidget(id, buildCalendar(ctx, id));
        scheduleMidnight(ctx);
    }

    static boolean anyWidget(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        return mgr.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetProvider.class)).length
            + mgr.getAppWidgetIds(new ComponentName(ctx, ShiftStripWidgetProvider.class)).length
            + mgr.getAppWidgetIds(new ComponentName(ctx, CalendarWidgetProvider.class)).length
            + mgr.getAppWidgetIds(new ComponentName(ctx, CalendarBigWidgetProvider.class)).length > 0;
    }

    static void scheduleMidnight(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_YEAR, 1);
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 1); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        am.setAndAllowWhileIdle(AlarmManager.RTC, c.getTimeInMillis(), midnightIntent(ctx));
    }

    static PendingIntent midnightIntent(Context ctx) {
        Intent i = new Intent(ctx, WidgetTickReceiver.class).setAction(ACTION_MIDNIGHT);
        return PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void cancelMidnightIfUnused(Context ctx) {
        if (anyWidget(ctx)) return;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(midnightIntent(ctx));
    }

    private WidgetCommon() {}
}
