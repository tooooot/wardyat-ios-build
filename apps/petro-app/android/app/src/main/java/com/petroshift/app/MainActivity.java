package com.petroshift.app;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShiftWidgetPlugin.class);
        registerPlugin(FootballCallPlugin.class);
        registerPlugin(ContactPickPlugin.class);
        super.onCreate(savedInstanceState);
        // بدء بارد من شاشة النداء/أزرار الإشعار: الواجهة لم تُحمَّل بعد، فنحفظ الإجراء لتأخذه عبر FootballCall.consume()
        if (FootballCallState.isCall(getIntent())) FootballCallState.setPending(getIntent());
        // بدء بارد من ضغط يوم في ويدجت التقويم
        WidgetDayState.setPending(WidgetDayState.dayOf(getIntent()));
        // بدء بارد من رابط دعوة petro://invite/<token>
        ContactPickPlugin.setPending(ContactPickPlugin.tokenOf(getIntent()));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        ContactPickPlugin.deliver(ContactPickPlugin.tokenOf(intent));
        String widgetDay = WidgetDayState.dayOf(intent);
        if (widgetDay != null && getBridge() != null && getBridge().getWebView() != null) {
            // التطبيق حيّ: نرسل اليوم للواجهة مباشرة (والتاريخ تحقّقنا من صيغته)
            final String js = "window.dispatchEvent(new CustomEvent('petro-widget-day',{detail:'" + widgetDay + "'}));";
            getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
            WidgetDayState.setPending(null);
        }
        if (!FootballCallState.isCall(intent) || getBridge() == null || getBridge().getWebView() == null) return;
        // التطبيق حيّ: نرسل الحدث للواجهة مباشرة
        try {
            JSONObject d = new JSONObject()
                    .put("gatheringId", intent.getStringExtra(FootballCallState.EXTRA_GATHERING))
                    .put("fieldId", intent.getStringExtra(FootballCallState.EXTRA_FIELD))
                    .put("type", intent.getStringExtra(FootballCallState.EXTRA_TYPE))
                    .put("action", FootballCallState.clean(intent.getStringExtra(FootballCallState.EXTRA_ACTION)));
            final String js = "window.dispatchEvent(new CustomEvent('petro-football-action',{detail:" + d + "}));";
            getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
        } catch (Exception ignored) { /* بيانات تالفة: نتجاهلها */ }
    }

    @Override
    public void onResume() {
        super.onResume();
        FootballCallState.foreground = true;
    }

    @Override
    public void onPause() {
        FootballCallState.foreground = false;
        super.onPause();
    }
}
