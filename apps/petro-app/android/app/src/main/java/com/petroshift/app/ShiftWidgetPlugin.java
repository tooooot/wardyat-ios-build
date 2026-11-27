package com.petroshift.app;

import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** يستلم من الواجهة جدول الورديات والتقويم والثيم ويحدّث الويدجتات فوراً. */
@CapacitorPlugin(name = "ShiftWidget")
public class ShiftWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        String cal = call.getString("cal");
        if (data == null || !data.startsWith("v1;") || data.length() > 20000
                || (cal != null && (!cal.startsWith("c1;") || cal.length() > 60000))) {
            call.reject("invalid data");
            return;
        }
        Context ctx = getContext();
        android.content.SharedPreferences.Editor e = WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_DATA, data);
        if (cal != null) e.putString(WidgetCommon.KEY_CAL, cal);
        String top = call.getString("top");
        if (top != null && top.startsWith("t1;") && top.length() <= 4000) e.putString(WidgetCommon.KEY_TOP, top);
        String theme = call.getString("theme");
        if (theme != null) e.putString(WidgetCommon.KEY_THEME, WidgetTheme.byId(theme).id);
        e.apply();
        WidgetCommon.updateAll(ctx);
        call.resolve(new JSObject());
    }

    /** اليوم الذي ضُغط في الويدجت وفتح التطبيق من البدء البارد (مرة واحدة) */
    @PluginMethod
    public void takePendingDay(PluginCall call) {
        JSObject r = new JSObject();
        String d = WidgetDayState.take();
        if (d != null) r.put("day", d);
        call.resolve(r);
    }

    @PluginMethod
    public void setTheme(PluginCall call) {
        String theme = call.getString("theme");
        if (theme == null) { call.reject("invalid theme"); return; }
        Context ctx = getContext();
        WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_THEME, WidgetTheme.byId(theme).id).apply();
        WidgetCommon.updateAll(ctx);
        call.resolve(new JSObject());
    }

    /** هل على الشاشة أي ويدجت من بترو؟ وهل يدعم المشغّل الإضافة بضغطة؟ */
    @PluginMethod
    public void hasWidget(PluginCall call) {
        JSObject r = new JSObject();
        r.put("has", WidgetCommon.anyWidget(getContext()));
        boolean can = false;
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            can = android.appwidget.AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported();
        }
        r.put("canPin", can);
        call.resolve(r);
    }

    /** نافذة النظام «إضافة الويدجت؟» — لا تُضاف دون موافقة المستخدم */
    @PluginMethod
    public void pinWidget(PluginCall call) {
        Context ctx = getContext();
        if (android.os.Build.VERSION.SDK_INT < 26) { call.reject("unsupported"); return; }
        android.appwidget.AppWidgetManager mgr = android.appwidget.AppWidgetManager.getInstance(ctx);
        if (!mgr.isRequestPinAppWidgetSupported()) { call.reject("unsupported"); return; }
        boolean ok = mgr.requestPinAppWidget(new android.content.ComponentName(ctx, CalendarBigWidgetProvider.class), null, null);
        JSObject r = new JSObject();
        r.put("requested", ok);
        call.resolve(r);
    }
}
