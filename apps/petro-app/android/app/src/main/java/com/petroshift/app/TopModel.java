package com.petroshift.app;

import java.util.Calendar;

/** عدّاد الراتب وكعب الشيك للويدجت: "t1;s=yyyy-MM-dd,...;k=yyyy-MM-dd,..." (s الراتب، k الكعب) يرسله التطبيق. نقي بلا اعتماد على أندرويد. */
public final class TopModel {
    /** أقرب موعد من النوع kind ('s' أو 'k') في اليوم todayKey أو بعده: عدد الأيام (0 = اليوم)، أو -1 إن لا موعد */
    public static int nextDays(String top, char kind, String todayKey) {
        if (top == null || !top.startsWith("t1;")) return -1;
        String prefix = kind + "=";
        for (String seg : top.substring(3).split(";")) {
            if (!seg.startsWith(prefix)) continue;
            int best = -1;
            for (String d : seg.substring(2).split(",")) {
                if (d.length() != 10) continue;
                int n = diff(todayKey, d);
                if (n >= 0 && (best < 0 || n < best)) best = n;
            }
            return best;
        }
        return -1;
    }

    static int diff(String a, String b) {
        try {
            long ta = at(a), tb = at(b);
            return (int) Math.round((tb - ta) / 86400000.0);
        } catch (RuntimeException e) { return -1000; }
    }

    private static long at(String k) {
        String[] p = k.split("-");
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]), 12, 0, 0);
        return c.getTimeInMillis();
    }

    /** نص العدّاد: «اليوم» / «يوم واحد» / «3 أيام» / «—» */
    public static String label(int days) {
        return days < 0 ? "—" : (days == 0 ? "اليوم" : WidgetModel.days(days));
    }

    private TopModel() {}
}
