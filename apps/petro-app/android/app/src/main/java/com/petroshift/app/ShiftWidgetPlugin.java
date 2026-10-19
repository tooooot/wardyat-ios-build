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
                || (cal != null && (!cal.startsWith("c1;") || cal.length() > 20000))) {
            call.reject("invalid data");
            return;
        }
        Context ctx = getContext();
        android.content.SharedPreferences.Editor e = WidgetCommon.prefs(ctx).edit().putString(WidgetCommon.KEY_DATA, data);
        if (cal != null) e.putString(WidgetCommon.KEY_CAL, cal);
        String theme = call.getString("theme");
        if (theme != null) e.putString(WidgetCommon.KEY_THEME, WidgetTheme.byId(theme).id);
        e.apply();
        WidgetCommon.updateAll(ctx);
        call.resolve(new JSObject());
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
}
