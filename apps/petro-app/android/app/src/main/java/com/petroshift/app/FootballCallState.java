package com.petroshift.app;

import android.content.Intent;

/**
 * حالة مشتركة بين خدمة الإشعارات وشاشة النداء والنشاط الرئيسي:
 * هل التطبيق ظاهر الآن؟ وما الإجراء المعلّق الذي لم تستلمه الواجهة بعد (بدء بارد)؟
 */
final class FootballCallState {
    static final String EXTRA_MARK = "petro_football";
    static final String EXTRA_GATHERING = "gatheringId";
    static final String EXTRA_FIELD = "fieldId";
    static final String EXTRA_ACTION = "action";
    static final String EXTRA_TYPE = "type";
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_BODY = "body";

    static volatile boolean foreground = false;
    private static String pGathering, pField, pAction;
    private static boolean pending = false;

    private FootballCallState() {}

    static boolean isCall(Intent i) { return i != null && i.getBooleanExtra(EXTRA_MARK, false); }

    static synchronized void setPending(Intent i) {
        pGathering = i.getStringExtra(EXTRA_GATHERING);
        pField = i.getStringExtra(EXTRA_FIELD);
        pAction = clean(i.getStringExtra(EXTRA_ACTION));
        pending = true;
    }

    /** يعيد المعلّق ويمسحه؛ null إن لم يكن هناك شيء */
    static synchronized String[] consume() {
        if (!pending) return null;
        pending = false;
        return new String[] { pGathering, pField, pAction };
    }

    /** لا نثق إلا بإجراءات معروفة (القيمة تأتي من Intent) */
    static String clean(String a) { return "join".equals(a) || "busy".equals(a) ? a : "open"; }
}
