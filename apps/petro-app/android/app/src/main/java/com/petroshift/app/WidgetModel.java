package com.petroshift.app;

import java.util.HashMap;
import java.util.Map;

/**
 * منطق عرض ويدجت الوردية — صنف نقي بلا اعتماد على أندرويد ليُختبر على JVM.
 * التنسيق: "v1;yyyy-MM-dd,type,day,len,nextType,nextLen;..." (type: m/a/n/o).
 * يحسبه التطبيق مسبقاً لـ60 يوماً، فيتحدث الويدجت عند منتصف الليل بلا فتح التطبيق.
 */
public final class WidgetModel {
    public static final int MAX_CELLS = 7;
    public static final int PAST = 0, NOW = 1, FUTURE = 2;

    static final class Entry {
        final char type; final int day, len; final char nextType; final int nextLen;
        Entry(char type, int day, int len, char nextType, int nextLen) {
            this.type = type; this.day = day; this.len = len; this.nextType = nextType; this.nextLen = nextLen;
        }
    }

    public static final class State {
        public boolean stale;          // لا بيانات لهذا اليوم → افتح التطبيق
        public char type = 'o';
        public String title = "";      // وردية الصباح
        public String progress = "";   // اليوم ٤ من ٧
        public String remaining = "";  // باقي ٣ أيام
        public String next = "";       // بعدها: راحة ٣ أيام
        public int cellCount;
        public String[] cellText = new String[MAX_CELLS];
        public int[] cellState = new int[MAX_CELLS];
    }

    static Map<String, Entry> parse(String data) {
        Map<String, Entry> out = new HashMap<>();
        if (data == null || !data.startsWith("v1;")) return out;
        for (String rec : data.substring(3).split(";")) {
            String[] f = rec.split(",");
            if (f.length != 6) continue;
            try {
                out.put(f[0], new Entry(f[1].charAt(0), Integer.parseInt(f[2]), Integer.parseInt(f[3]),
                        f[4].charAt(0), Integer.parseInt(f[5])));
            } catch (RuntimeException ignored) { /* سجل تالف يُتجاهل */ }
        }
        return out;
    }

    public static String label(char t) {
        switch (t) {
            case 'm': return "وردية الصباح";
            case 'a': return "وردية العصر";
            case 'n': return "وردية الليل";
            default: return "راحة";
        }
    }

    public static String arabicDigits(String t) {
        StringBuilder sb = new StringBuilder();
        for (char c : t.toCharArray()) sb.append(c >= '0' && c <= '9' ? (char) ('٠' + (c - '0')) : (c == '.' ? '٫' : c));
        return sb.toString();
    }

    public static String arabicDigits(int n) {
        StringBuilder sb = new StringBuilder();
        for (char c : String.valueOf(n).toCharArray()) sb.append((char) ('٠' + (c - '0')));
        return sb.toString();
    }

    /** عدد الأيام بصيغته الصحيحة: يوم واحد / يومان / ٣ أيام / ١١ يوماً */
    public static String days(int n) {
        if (n == 1) return "يوم واحد";
        if (n == 2) return "يومان";
        if (n >= 3 && n <= 10) return arabicDigits(n) + " أيام";
        return arabicDigits(n) + " يوماً";
    }

    public static State render(String data, String todayKey) {
        State s = new State();
        Entry e = parse(data).get(todayKey);
        if (e == null) { s.stale = true; s.title = "افتح التطبيق لتحديث الجدول"; return s; }
        s.type = e.type;
        s.title = label(e.type);
        s.progress = "اليوم " + arabicDigits(e.day) + " من " + arabicDigits(e.len);
        int rem = e.len - e.day;
        s.remaining = rem == 0 ? "آخر يوم في هذه الفترة" : "باقي " + days(rem);
        s.next = "بعدها: " + label(e.nextType) + " " + days(e.nextLen);
        // نافذة حتى 7 خانات: كل أيام الكتلة إن قلّت عن 7، وإلا 7 أيام تتوسطها (قدر الإمكان) اليوم الحالي
        int count = Math.min(e.len, MAX_CELLS);
        int start = e.len <= MAX_CELLS ? 0 : Math.min(Math.max(e.day - 1 - 3, 0), e.len - MAX_CELLS);
        s.cellCount = count;
        for (int i = 0; i < count; i++) {
            int abs = start + i; // 0-based داخل الكتلة
            s.cellText[i] = arabicDigits(abs + 1);
            s.cellState[i] = abs < e.day - 1 ? PAST : (abs == e.day - 1 ? NOW : FUTURE);
        }
        return s;
    }

    private WidgetModel() {}
}
