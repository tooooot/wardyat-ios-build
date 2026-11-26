package com.petroshift.app;

import android.content.Intent;

/** يوم ضُغط عليه في ويدجت التقويم؛ يُحفظ للبدء البارد حتى تأخذه الواجهة (ShiftWidget.takePendingDay). */
final class WidgetDayState {
    static final String EXTRA_DAY = "petro_widget_day";
    private static String pending;

    /** مفتاح اليوم إن كانت النيّة من ويدجت التقويم وصيغته صحيحة، وإلا null */
    static String dayOf(Intent i) {
        if (i == null) return null;
        String d = i.getStringExtra(EXTRA_DAY);
        return d != null && d.matches("\\d{4}-\\d{2}-\\d{2}") ? d : null;
    }

    static synchronized void setPending(String d) { pending = d; }

    static synchronized String take() { String d = pending; pending = null; return d; }

    private WidgetDayState() {}
}
