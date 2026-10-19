package com.petroshift.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** شريط الوردية 4×1: سطران وخانات الأيام في صف واحد. */
public class ShiftStripWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, WidgetCommon.buildShift(ctx, R.layout.shift_strip_widget, false));
        WidgetCommon.scheduleMidnight(ctx);
    }
    @Override public void onDisabled(Context ctx) { WidgetCommon.cancelMidnightIfUnused(ctx); }
}
