package com.petroshift.app;

import static org.junit.Assert.*;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Parcel;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;

import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;
import java.time.LocalDate;
import java.time.chrono.HijrahChronology;
import java.time.chrono.HijrahDate;
import java.util.Calendar;

/** يرسم ويدجت التقويم على أندرويد حقيقي (محاكي): يحفظ لقطة PNG، يقيس حجم الـRemoteViews، ويجرّب الأسهم والضغط على يوم. */
@RunWith(AndroidJUnit4.class)
public class WidgetEmuTest {
    final StringBuilder rep = new StringBuilder();

    void seed(Context ctx) {
        Calendar c = Calendar.getInstance();
        int cy = c.get(Calendar.YEAR), cm = c.get(Calendar.MONTH);
        StringBuilder v1 = new StringBuilder("v1;");
        Calendar d = Calendar.getInstance();
        d.add(Calendar.DAY_OF_MONTH, -4);
        for (int i = 0; i < 60; i++) {
            v1.append(CalendarModel.key(d)).append(",m,").append(Math.min(i % 7 + 1, 7)).append(",7,o,3;");
            d.add(Calendar.DAY_OF_MONTH, 1);
        }
        StringBuilder cal = new StringBuilder("c1;");
        Calendar s = Calendar.getInstance();
        s.clear(); s.set(cy, cm - 12, 1);
        Calendar e = Calendar.getInstance();
        e.clear(); e.set(cy, cm + 13, 1);
        char[] ty = {'m', 'm', 'm', 'm', 'm', 'm', 'm', 'o', 'o', 'o', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'n', 'n', 'n', 'o'};
        int i = 0;
        while (s.before(e)) {
            LocalDate ld = LocalDate.of(s.get(Calendar.YEAR), s.get(Calendar.MONTH) + 1, s.get(Calendar.DAY_OF_MONTH));
            HijrahDate h = HijrahChronology.INSTANCE.date(ld);
            String head = CalendarModel.key(s) + "," + ty[i % ty.length] + "," + h.get(java.time.temporal.ChronoField.DAY_OF_MONTH) + ","
                + h.get(java.time.temporal.ChronoField.MONTH_OF_YEAR) + "," + h.get(java.time.temporal.ChronoField.YEAR);
            boolean cur = s.get(Calendar.YEAR) == cy && s.get(Calendar.MONTH) == cm;
            int dom = s.get(Calendar.DAY_OF_MONTH);
            String rec = head;
            if (cur && dom == 5) rec = head + ",4,0,0,";
            else if (cur && dom == 12) rec = head + ",0,1,0,";
            else if (cur && dom >= 9 && dom <= 10) rec = head + ",0,0,1,";
            else if (cur && dom == 20) rec = head + ",2,0,0,ec4899:a855f7";
            else if (cur && dom == 27) rec = head + ",0,0,0,10b981";
            cal.append(rec).append(';');
            s.add(Calendar.DAY_OF_MONTH, 1);
            i++;
        }
        rep.append("cal data chars: ").append(cal.length()).append('\n');
        Calendar t3 = Calendar.getInstance(); t3.add(Calendar.DAY_OF_MONTH, 3);
        Calendar t1 = Calendar.getInstance(); t1.add(Calendar.DAY_OF_MONTH, 1);
        String top = "t1;s=" + CalendarModel.key(t3) + ";k=" + CalendarModel.key(t1);
        WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_TOP, top).putString(WidgetCommon.KEY_DATA, v1.toString()).putString(WidgetCommon.KEY_CAL, cal.toString())
            .putInt(WidgetCommon.KEY_OFFSET, 0).putString(WidgetCommon.KEY_THEME, "petro").commit();
    }

    File outDir(Context ctx) { File f = ctx.getExternalFilesDir(null); f.mkdirs(); return f; }

    void shot(Context ctx, String name) throws Throwable { shot(ctx, name, 340, 520); }

    void shot(Context ctx, String name, int wDp, int hDp) throws Throwable {
        WidgetCommon.sizeOverride = new int[]{wDp, hDp};
        shotView(ctx, name, WidgetCommon.buildCalendar(ctx), wDp, hDp);
    }

    void shotView(Context ctx, String name, final RemoteViews rv, int wDp, int hDp) throws Throwable {
        Parcel p = Parcel.obtain();
        rv.writeToParcel(p, 0);
        rep.append(name).append(" parcel bytes: ").append(p.dataSize()).append('\n');
        p.recycle();
        final float den = ctx.getResources().getDisplayMetrics().density;
        final int w = Math.round(wDp * den), h = Math.round(hDp * den);
        final Bitmap[] out = new Bitmap[1];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            try {
                FrameLayout host = new FrameLayout(ctx);
                View v = rv.apply(ctx, host);
                host.addView(v, new FrameLayout.LayoutParams(w, h));
                host.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
                host.layout(0, 0, w, h);
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                b.eraseColor(0xFFCCD6D0);
                host.draw(new Canvas(b));
                out[0] = b;
            } catch (Throwable t) { rep.append("APPLY FAILED: ").append(Log.getStackTraceString(t)).append('\n'); }
        });
        if (out[0] != null) {
            try (FileOutputStream fo = new FileOutputStream(new File(outDir(ctx), name + ".png"))) { out[0].compress(Bitmap.CompressFormat.PNG, 100, fo); }
        }
    }

    @Test public void renderNavigateAndTap() throws Throwable {
        Context ctx = ApplicationProvider.getApplicationContext();
        try {
            seed(ctx);
            long t0 = System.nanoTime();
            shot(ctx, "cal_now");
            rep.append("render ms: ").append((System.nanoTime() - t0) / 1000000).append('\n');

            shot(ctx, "cal_tall", 360, 640);
            shot(ctx, "cal_4x6", 340, 520);
            shot(ctx, "cal_4x5", 340, 430);
            shot(ctx, "cal_4x4", 340, 300);
            WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_THEME, "dark").commit();
            shot(ctx, "cal_dark", 340, 520);
            WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_THEME, "petro").commit();
            WidgetCommon.sizeOverride = null;
            shotView(ctx, "shift_4x2", WidgetCommon.buildShift(ctx, R.layout.shift_widget, true), 340, 150);
            shotView(ctx, "shift_4x2_tall", WidgetCommon.buildShift(ctx, R.layout.shift_widget, true), 340, 230);
            shotView(ctx, "shift_4x1", WidgetCommon.buildShift(ctx, R.layout.shift_strip_widget, false), 340, 80);

            // السهم «التالي» كما يضغطه المستخدم: يمرّ عبر PendingIntent إلى CalendarWidgetProvider
            final RemoteViews rv = WidgetCommon.buildCalendar(ctx);
            final View[] root = new View[1];
            InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
                root[0] = rv.apply(ctx, new FrameLayout(ctx));
                root[0].findViewById(R.id.w_next).performClick();
            });
            Thread.sleep(2500);
            int off = WidgetCommon.calOffset(ctx);
            rep.append("offset after next click: ").append(off).append('\n');
            shot(ctx, "cal_next");

            // الضغط على يوم: يجب أن يفتح التطبيق ويحفظ اليوم (البدء البارد)
            WidgetCommon.prefs(ctx).edit().putInt(WidgetCommon.KEY_OFFSET, 0).commit();
            CalendarModel.State st = CalendarModel.render(WidgetCommon.prefs(ctx).getString(WidgetCommon.KEY_CAL, null), WidgetCommon.todayKey(), 0);
            int idx = -1;
            for (int i = 0; i < st.cells.length; i++) if (st.cells[i].today) idx = i;
            final int cellIdx = idx;
            rep.append("today cell index: ").append(idx).append(" key=").append(idx >= 0 ? st.cells[idx].key : "?").append('\n');
            final RemoteViews rv2 = WidgetCommon.buildCalendar(ctx);
            InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
                View r = rv2.apply(ctx, new FrameLayout(ctx));
                r.findViewById(WidgetCommon.CAL_IDS[cellIdx]).performClick();
            });
            String got = null;
            for (int i = 0; i < 20 && got == null; i++) { Thread.sleep(500); got = WidgetDayState.take(); }
            rep.append("day received by app: ").append(got).append('\n');
            assertEquals(st.cells[idx].key, got);
        } catch (Throwable t) {
            rep.append("TEST FAILED: ").append(Log.getStackTraceString(t)).append('\n');
            throw t;
        } finally {
            try (FileOutputStream fo = new FileOutputStream(new File(outDir(ctx), "report.txt"))) { fo.write(rep.toString().getBytes("UTF-8")); } catch (Exception ignored) { }
        }
    }
}
