package com.petroshift.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** ويدجت الوردية 4×2: الوردية واليوم والمتبقي وخانات أيام الكتلة. يعمل بلا إنترنت ولا فتح التطبيق. */
public class ShiftWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, WidgetCommon.buildShift(ctx, R.layout.shift_widget, true));
        WidgetCommon.scheduleMidnight(ctx);
    }
    @Override public void onDisabled(Context ctx) { WidgetCommon.cancelMidnightIfUnused(ctx); }
}
