package com.petroshift.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** منتصف الليل: يعيد رسم الويدجتات الثلاثة ويرجع التقويم للشهر الحالي. */
public class WidgetTickReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent intent) {
        if (!WidgetCommon.ACTION_MIDNIGHT.equals(intent.getAction())) return;
        WidgetCommon.prefs(ctx).edit().putInt(WidgetCommon.KEY_OFFSET, 0).apply();
        WidgetCommon.updateAll(ctx);
    }
}
