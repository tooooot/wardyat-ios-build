package com.petroshift.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/** تقويم الشهر 4×4 بألوان الوردية، وأزرار الشهر السابق/التالي. */
public class CalendarWidgetProvider extends AppWidgetProvider {
    static final String ACTION_NAV = "com.petroshift.app.CALENDAR_NAV";

    @Override public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, WidgetCommon.buildCalendar(ctx, id));
        WidgetCommon.scheduleMidnight(ctx);
    }

    /** تغيّر حجم الويدجت (سحب الأطراف): نعيد الرسم ليتكيّف التخطيط */
    @Override public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, android.os.Bundle newOptions) {
        mgr.updateAppWidget(id, WidgetCommon.buildCalendar(ctx, id));
    }

    @Override public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (ACTION_NAV.equals(intent.getAction())) {
            int next = Math.max(CalendarModel.MIN_OFFSET,
                Math.min(CalendarModel.MAX_OFFSET, WidgetCommon.calOffset(ctx) + intent.getIntExtra("delta", 0)));
            WidgetCommon.prefs(ctx).edit().putInt(WidgetCommon.KEY_OFFSET, next).apply();
            WidgetCommon.updateAll(ctx);
        }
    }

    @Override public void onDisabled(Context ctx) { WidgetCommon.cancelMidnightIfUnused(ctx); }
}
