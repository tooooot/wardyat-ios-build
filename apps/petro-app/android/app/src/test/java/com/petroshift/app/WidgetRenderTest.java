package com.petroshift.app;

import static org.junit.Assert.*;

import android.app.Application;
import android.content.Context;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;

import androidx.test.core.app.ApplicationProvider;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

import java.util.Calendar;

/** يرسم الويدجتات الثلاثة فعلياً بتخطيطاتها الحقيقية (RemoteViews.apply) ويتحقق من النصوص والثيمات. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class WidgetRenderTest {
    Context ctx;

    @Before public void setUp() {
        ctx = ApplicationProvider.getApplicationContext();
        String today = WidgetCommon.todayKey();
        // بيانات الوردية: اليوم هو اليوم 5 من 7 صباح
        StringBuilder v1 = new StringBuilder("v1;");
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_MONTH, -4);
        for (int i = 0; i < 20; i++) {
            v1.append(CalendarModel.key(c)).append(",m,").append(Math.min(i + 1, 7)).append(",7,o,3;");
            c.add(Calendar.DAY_OF_MONTH, 1);
        }
        StringBuilder cal = new StringBuilder("c1;");
        c = Calendar.getInstance();
        c.set(Calendar.DAY_OF_MONTH, 1); c.add(Calendar.MONTH, -1);
        for (int i = 0; i < 130; i++) {
            cal.append(CalendarModel.key(c)).append(',').append("mano".charAt(i % 4)).append(';');
            c.add(Calendar.DAY_OF_MONTH, 1);
        }
        WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_DATA, v1.toString())
            .putString(WidgetCommon.KEY_CAL, cal.toString()).putInt(WidgetCommon.KEY_OFFSET, 0)
            .putString(WidgetCommon.KEY_THEME, "petro").commit();
    }

    View inflate(RemoteViews rv) { return rv.apply(ctx, new FrameLayout(ctx)); }
    String text(View root, int id) { return ((TextView) root.findViewById(id)).getText().toString(); }

    @Test public void shiftWidget4x2() {
        View v = inflate(WidgetCommon.buildShift(ctx, R.layout.shift_widget, true));
        assertTrue(text(v, R.id.w_title).startsWith("وردية الصباح · اليوم"));
        assertTrue(text(v, R.id.w_progress).startsWith("الراتب"));
        assertTrue(text(v, R.id.w_remaining).startsWith("بعدها"));
        assertEquals(View.VISIBLE, v.findViewById(R.id.wc0).getVisibility());
        assertEquals(View.VISIBLE, v.findViewById(R.id.wc6).getVisibility());
        assertNotNull(v.findViewById(R.id.w_logo));
    }

    @Test public void stripWidget4x1() {
        View v = inflate(WidgetCommon.buildShift(ctx, R.layout.shift_strip_widget, false));
        assertEquals("وردية الصباح", text(v, R.id.w_title));
        assertTrue(text(v, R.id.w_remaining).contains("الراتب"));
        assertEquals(View.VISIBLE, v.findViewById(R.id.w_cells).getVisibility());
        assertEquals(View.VISIBLE, v.findViewById(R.id.wc6).getVisibility());
    }

    @Test public void staleShowsOpenAppHint() {
        WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_DATA, "v1;2000-01-01,m,1,7,o,3;").commit();
        View v = inflate(WidgetCommon.buildShift(ctx, R.layout.shift_strip_widget, false));
        assertEquals("افتح التطبيق لتحديث الجدول", text(v, R.id.w_title));
        assertEquals(View.GONE, v.findViewById(R.id.w_cells).getVisibility());
    }

    @Test public void calendar4x4() {
        View v = inflate(WidgetCommon.buildCalendar(ctx));
        assertTrue(text(v, R.id.w_title).length() > 5);
        assertEquals("أحد", text(v, R.id.cw0));
        assertEquals("سبت", text(v, R.id.cw6));
        int days = 0;
        for (int id : WidgetCommon.CAL_IDS) {
            CharSequence d = v.findViewById(id).getContentDescription();
            if (d != null && d.length() > 0) days++;
        }
        assertTrue(days >= 28 && days <= 31);
        assertTrue(text(v, R.id.lg0).contains("دوام صبح"));
    }

    @Test public void calendarNavigationChangesMonth() {
        String t0 = text(inflate(WidgetCommon.buildCalendar(ctx)), R.id.w_title);
        WidgetCommon.prefs(ctx).edit().putInt(WidgetCommon.KEY_OFFSET, 1).commit();
        String t1 = text(inflate(WidgetCommon.buildCalendar(ctx)), R.id.w_title);
        assertNotEquals(t0, t1);
    }

    @Test public void themesApplyAndFallBack() {
        for (WidgetTheme th : WidgetTheme.ALL) {
            WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_THEME, th.id).commit();
            View a = inflate(WidgetCommon.buildShift(ctx, R.layout.shift_widget, true));
            assertEquals(th.primary, ((TextView) a.findViewById(R.id.w_title)).getCurrentTextColor());
            View b = inflate(WidgetCommon.buildCalendar(ctx));
            assertEquals(th.primary, ((TextView) b.findViewById(R.id.w_title)).getCurrentTextColor());
        }
        WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_THEME, "nonsense").commit();
        assertEquals("petro", WidgetCommon.theme(ctx).id);
    }

    @Test public void updateAllDoesNotCrashWithNoWidgetsPlaced() {
        WidgetCommon.updateAll(ctx);
    }
}
