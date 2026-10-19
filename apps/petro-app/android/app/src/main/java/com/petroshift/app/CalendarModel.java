package com.petroshift.app;

import java.util.Calendar;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.text.SimpleDateFormat;

/**
 * منطق ويدجت التقويم الشهري — صنف نقي بلا اعتماد على أندرويد ليُختبر على JVM.
 * التنسيق: "c1;yyyy-MM-dd,type;..." (type: m/a/n/o) يحسبه التطبيق من أول الشهر الماضي لنحو 4 أشهر.
 * الأسبوع يبدأ الأحد (مطابق لتقويم التطبيق).
 */
public final class CalendarModel {
    public static final int CELLS = 42, PAST = 0, NOW = 1, FUTURE = 2;
    public static final int MIN_OFFSET = -1, MAX_OFFSET = 2;
    static final String[] MONTHS = {"يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"};
    public static final String[] WEEKDAYS = {"أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"};

    public static final class Cell {
        public boolean inMonth;   // يوم من الشهر المعروض
        public String text = "";  // رقم اليوم بالعربية
        public char type = 0;     // m/a/n/o أو 0 إن لا بيانات
        public int state = FUTURE;
        public boolean today;
    }

    public static final class State {
        public String title = "";
        public Cell[] cells = new Cell[CELLS];
        public boolean hasData;
        public boolean canPrev, canNext;
    }

    static Map<String, Character> parse(String data) {
        Map<String, Character> out = new HashMap<>();
        if (data == null || !data.startsWith("c1;")) return out;
        for (String rec : data.substring(3).split(";")) {
            String[] f = rec.split(",");
            if (f.length != 2 || f[1].isEmpty()) continue;
            out.put(f[0], f[1].charAt(0));
        }
        return out;
    }

    static String key(Calendar c) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime());
    }

    /** todayKey بصيغة yyyy-MM-dd؛ offset = إزاحة الأشهر عن الشهر الحالي */
    public static State render(String data, String todayKey, int offset) {
        offset = Math.max(MIN_OFFSET, Math.min(MAX_OFFSET, offset));
        Map<String, Character> map = parse(data);
        Calendar today = Calendar.getInstance(Locale.US);
        String[] t = todayKey.split("-");
        today.clear();
        today.set(Integer.parseInt(t[0]), Integer.parseInt(t[1]) - 1, Integer.parseInt(t[2]), 12, 0, 0);

        Calendar first = (Calendar) today.clone();
        first.set(Calendar.DAY_OF_MONTH, 1);
        first.add(Calendar.MONTH, offset);
        int month = first.get(Calendar.MONTH), year = first.get(Calendar.YEAR);

        State s = new State();
        s.title = MONTHS[month] + " " + WidgetModel.arabicDigits(year);
        s.canPrev = offset > MIN_OFFSET;
        s.canNext = offset < MAX_OFFSET;

        Calendar d = (Calendar) first.clone();
        d.add(Calendar.DAY_OF_MONTH, -(first.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY));
        String tk = todayKey;
        for (int i = 0; i < CELLS; i++) {
            Cell c = new Cell();
            c.inMonth = d.get(Calendar.MONTH) == month;
            String k = key(d);
            if (c.inMonth) {
                c.text = WidgetModel.arabicDigits(d.get(Calendar.DAY_OF_MONTH));
                Character ty = map.get(k);
                if (ty != null) { c.type = ty; s.hasData = true; }
                c.today = k.equals(tk);
                int cmp = k.compareTo(tk);
                c.state = cmp < 0 ? PAST : (cmp == 0 ? NOW : FUTURE);
            }
            s.cells[i] = c;
            d.add(Calendar.DAY_OF_MONTH, 1);
        }
        return s;
    }

    private CalendarModel() {}
}
