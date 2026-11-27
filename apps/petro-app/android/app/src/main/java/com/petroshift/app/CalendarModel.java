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
    public static final int MIN_OFFSET = -12, MAX_OFFSET = 12;
    static final String[] MONTHS = {"يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"};
    static final String[] HIJRI_MONTHS = {"محرم", "صفر", "ربيع الأول", "ربيع الثاني", "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان", "رمضان", "شوال", "ذو القعدة", "ذو الحجة"};
    static final String[] DAYNAMES = {"الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"};
    public static final String[] WEEKDAYS = {"أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"};

    public static final class Cell {
        public boolean inMonth;   // يوم من الشهر المعروض
        public String text = "";  // رقم اليوم بالعربية
        public String hijri = ""; // اليوم الهجري بالعربية (فارغ إن لم تصل بيانات هجرية)
        public String key = "";   // yyyy-MM-dd لليوم (للضغط)
        public String ot = "";    // ساعات العمل الإضافي بالعربية (فارغ = لا شيء)
        public String sh = "";    // ساعات ناقصة بالعربية
        public boolean vac;       // إجازة مسجّلة (حلقة حمراء)
        public int[] strips = new int[0]; // ألوان شرائط الأحداث ARGB
        public char type = 0;     // m/a/n/o أو 0 إن لا بيانات
        public int state = FUTURE;
        public boolean today;
    }

    public static final class State {
        public String title = "";
        /** سطر التاريخ: الشهر الحالي «٦ رجب ١٤٤٠ هـ الموافق ٥ نوفمبر ٢٠٢٦»، وغيره «رجب – شعبان ١٤٤٠ هـ» */
        public String dateLine = "";
        /** صندوق «اليوم»: هجري وميلادي كبيران (فارغة إن لم تصل بيانات هجرية) */
        public String hDay = "", hMonthYear = "", gDay = "", gMonthYear = "", weekday = "";
        public Cell[] cells = new Cell[CELLS];
        public boolean hasData;
        /** عدد صفوف الأسابيع التي فيها أيام من الشهر (4–6)، والباقي يُخفى ليكبر ما بقي */
        public int rows = 6;
        public boolean canPrev, canNext;
    }

    static final class Rec { char type; int hd, hm, hy; double ot, sh; boolean vac; int[] strips = new int[0]; }

    static Map<String, Rec> parse(String data) {
        Map<String, Rec> out = new HashMap<>();
        if (data == null || !data.startsWith("c1;")) return out;
        for (String rec : data.substring(3).split(";")) {
            String[] f = rec.split(",");
            if ((f.length != 2 && f.length != 5 && f.length < 8) || f[1].isEmpty()) continue;
            Rec r = new Rec();
            r.type = f[1].charAt(0);
            if (f.length >= 5) {
                try { r.hd = Integer.parseInt(f[2]); r.hm = Integer.parseInt(f[3]); r.hy = Integer.parseInt(f[4]); }
                catch (NumberFormatException e) { r.hd = 0; }
            }
            if (f.length >= 8) {
                try { r.ot = Double.parseDouble(f[5]); r.sh = Double.parseDouble(f[6]); } catch (NumberFormatException e) { r.ot = 0; r.sh = 0; }
                r.vac = "1".equals(f[7]);
                if (f.length >= 9 && !f[8].isEmpty()) {
                    String[] cs = f[8].split(":");
                    int[] cols = new int[Math.min(4, cs.length)];
                    int n = 0;
                    for (int i = 0; i < cols.length; i++) {
                        try { cols[n] = 0xFF000000 | Integer.parseInt(cs[i], 16); n++; } catch (NumberFormatException ignored) { /* لون تالف */ }
                    }
                    r.strips = java.util.Arrays.copyOf(cols, n);
                }
            }
            out.put(f[0], r);
        }
        return out;
    }

    static String fmtHours(double h) {
        return WidgetModel.num(h == Math.rint(h) ? String.valueOf((int) h) : String.valueOf(h));
    }

    static boolean validH(Rec r) { return r != null && r.hd >= 1 && r.hd <= 30 && r.hm >= 1 && r.hm <= 12 && r.hy > 1000; }

    static String key(Calendar c) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime());
    }

    /** todayKey بصيغة yyyy-MM-dd؛ offset = إزاحة الأشهر عن الشهر الحالي */
    public static State render(String data, String todayKey, int offset) {
        offset = Math.max(MIN_OFFSET, Math.min(MAX_OFFSET, offset));
        Map<String, Rec> map = parse(data);
        Calendar today = Calendar.getInstance(Locale.US);
        String[] t = todayKey.split("-");
        today.clear();
        today.set(Integer.parseInt(t[0]), Integer.parseInt(t[1]) - 1, Integer.parseInt(t[2]), 12, 0, 0);

        Calendar first = (Calendar) today.clone();
        first.set(Calendar.DAY_OF_MONTH, 1);
        first.add(Calendar.MONTH, offset);
        int month = first.get(Calendar.MONTH), year = first.get(Calendar.YEAR);

        State s = new State();
        s.title = MONTHS[month] + " " + WidgetModel.num(year);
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
                c.text = WidgetModel.num(d.get(Calendar.DAY_OF_MONTH));
                Rec ty = map.get(k);
                c.key = k;
                if (ty != null) {
                    c.type = ty.type; s.hasData = true;
                    if (validH(ty)) c.hijri = WidgetModel.num(ty.hd);
                    if (ty.ot > 0) c.ot = fmtHours(ty.ot);
                    if (ty.sh > 0) c.sh = fmtHours(ty.sh);
                    c.vac = ty.vac;
                    c.strips = ty.strips;
                }
                c.today = k.equals(tk);
                int cmp = k.compareTo(tk);
                c.state = cmp < 0 ? PAST : (cmp == 0 ? NOW : FUTURE);
            }
            s.cells[i] = c;
            d.add(Calendar.DAY_OF_MONTH, 1);
        }
        int usedRows = 0;
        for (int r = 0; r < 6; r++) { boolean any = false; for (int k = 0; k < 7; k++) any |= s.cells[r * 7 + k].inMonth; if (any) usedRows = r + 1; }
        s.rows = Math.max(4, usedRows);
        s.dateLine = dateLine(map, first);
        Rec tr = map.get(tk);
        s.gDay = WidgetModel.num(today.get(Calendar.DAY_OF_MONTH));
        s.gMonthYear = MONTHS[today.get(Calendar.MONTH)] + " " + WidgetModel.num(today.get(Calendar.YEAR));
        s.weekday = DAYNAMES[today.get(Calendar.DAY_OF_WEEK) - 1];
        if (validH(tr)) {
            s.hDay = WidgetModel.num(tr.hd);
            s.hMonthYear = HIJRI_MONTHS[tr.hm - 1] + " " + WidgetModel.num(tr.hy);
        }
        return s;
    }

    /** الأشهر الهجرية التي يغطيها الشهر المعروض: «جمادى الآخرة – رجب 1448 هـ» (تحت اسم الشهر كما في التطبيق) */
    private static String dateLine(Map<String, Rec> map, Calendar first) {
        Calendar last = (Calendar) first.clone();
        last.set(Calendar.DAY_OF_MONTH, last.getActualMaximum(Calendar.DAY_OF_MONTH));
        Rec a = map.get(key(first)), z = map.get(key(last));
        if (!validH(a) || !validH(z)) return "";
        if (a.hm == z.hm && a.hy == z.hy) return HIJRI_MONTHS[a.hm - 1] + " " + WidgetModel.num(a.hy) + " هـ";
        if (a.hy == z.hy) return HIJRI_MONTHS[a.hm - 1] + " – " + HIJRI_MONTHS[z.hm - 1] + " " + WidgetModel.num(a.hy) + " هـ";
        return HIJRI_MONTHS[a.hm - 1] + " " + WidgetModel.num(a.hy) + " – " + HIJRI_MONTHS[z.hm - 1] + " " + WidgetModel.num(z.hy) + " هـ";
    }

    /** ما يناسب حجم الويدجت الفعلي: شريط الراتب والوسيلة يُسقطان حين يضيق الارتفاع، والخانة تتبع المتاح (كخانة التطبيق المربعة). */
    public static final class Plan {
        public boolean strip;      // شريط الراتب وكعب الشيك والتاريخ (HomeCountdownStrip)
        public boolean legend;     // سطر وسيلة الإيضاح (ShiftsLegendBar)
        public int cellH;          // ارتفاع صورة خانة اليوم بالبكسل المرجعي (عرضها 112)
        public boolean hijri;      // الرقم الهجري تحت الميلادي
        public boolean letter;     // حرف الوردية في السطر الثالث
        public boolean chips;      // صف الأيام السبعة القادمة داخل بطاقة اليوم حين تطول
        public boolean panel;      // بطاقة «اليوم» أسفل التقويم تملأ ما بقي من الارتفاع بدل فراغ فارغ
    }

    public static Plan plan(int widthDp, int heightDp) { return plan(widthDp, heightDp, 6); }

    /**
     * الخانة مربعة كما في التطبيق (aspect-square) والويدجت يلائم محتواه: تُسقَط وسيلة الإيضاح ثم شريط الراتب حين يضيق الارتفاع،
     * وإن بقي ضيقاً قصُر ارتفاع الخانة (لا يزيد عن عرضها أبداً). الثوابت مقاسة من التخطيط على محاكي حقيقي.
     */
    public static Plan plan(int widthDp, int heightDp, int rows) {
        Plan p = new Plan();
        int r = Math.max(4, rows);
        double side = Math.max(24, (widthDp - 16 - 4) / 7.0 - 4);  // عرض الخانة بلا هوامشها
        double slot = side + 4;                                     // مع هامش 2dp من كل جهة
        int base = 16 + 48 + 24 + 4 + 8;                            // حشوة + شريط الشهر + أيام الأسبوع + حشوة الشبكة + هامش أمان
        int strip = 62, legend = 38;
        double need = r * slot;
        if (heightDp >= base + strip + legend + need) { p.strip = true; p.legend = true; }
        else if (heightDp >= base + legend + need) { p.legend = true; }
        int fixed = base + (p.strip ? strip : 0) + (p.legend ? legend : 0);
        double leftover = heightDp - fixed - need;
        // ما بقي بعد خانات مربعة: بطاقة «اليوم» إن اتسع لها، وإلا تمتد الخانات حتى 8% فقط ليختفي الفراغ دون أن تبدو مستطيلة
        p.panel = leftover >= 64;
        p.chips = leftover >= 120;
        double cellSlot = Math.max(50, heightDp - fixed - (p.panel ? 70 : 0)) / (double) r;
        double ratio = Math.min(p.panel ? 1.0 : 1.08, Math.max(0.5, (cellSlot - 4) / side));
        p.cellH = (int) Math.round(112 * ratio);
        p.hijri = p.cellH >= 66;
        p.letter = p.cellH >= 92;
        return p;
    }

    private CalendarModel() {}
}
