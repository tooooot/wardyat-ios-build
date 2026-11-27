package com.petroshift.app;

import static org.junit.Assert.*;

import org.junit.Test;

public class CalendarModelTest {
    // أكتوبر 2026: الخميس 1 أكتوبر؛ ورديات: 1-7 صباح، 8-10 راحة، 11-17 عصر ... (للاختبار فقط)
    static String data() {
        StringBuilder sb = new StringBuilder("c1;");
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.clear(); c.set(2026, 8, 1);
        for (int i = 0; i < 130; i++) {
            char t = i % 21 < 7 ? 'm' : (i % 21 < 10 ? 'o' : (i % 21 < 17 ? 'a' : 'n'));
            sb.append(CalendarModel.key(c)).append(',').append(t).append(';');
            c.add(java.util.Calendar.DAY_OF_MONTH, 1);
        }
        return sb.toString();
    }

    @Test public void monthLayoutSundayFirst() {
        CalendarModel.State s = CalendarModel.render(data(), "2026-10-11", 0);
        assertEquals("أكتوبر 2026", s.title);
        // 1 أكتوبر 2026 خميس → الخانة 4 (الأحد=0)
        assertFalse(s.cells[3].inMonth);
        assertTrue(s.cells[4].inMonth);
        assertEquals("1", s.cells[4].text);
        int inMonth = 0; for (CalendarModel.Cell c : s.cells) if (c.inMonth) inMonth++;
        assertEquals(31, inMonth);
        assertTrue(s.hasData);
    }

    @Test public void todayAndStates() {
        CalendarModel.State s = CalendarModel.render(data(), "2026-10-11", 0);
        CalendarModel.Cell today = s.cells[4 + 10];
        assertEquals("11", today.text);
        assertTrue(today.today);
        assertEquals(CalendarModel.NOW, today.state);
        assertEquals(CalendarModel.PAST, s.cells[4].state);
        assertEquals(CalendarModel.FUTURE, s.cells[4 + 20].state);
    }

    @Test public void navigationClampedAndTitles() {
        assertEquals("سبتمبر 2026", CalendarModel.render(data(), "2026-10-11", -1).title);
        assertEquals("نوفمبر 2026", CalendarModel.render(data(), "2026-10-11", 1).title);
        // التصفح سنة للخلف وسنة للأمام ثم يتوقف
        assertEquals("أكتوبر 2025", CalendarModel.render(data(), "2026-10-11", -12).title);
        assertEquals(CalendarModel.render(data(), "2026-10-11", -12).title, CalendarModel.render(data(), "2026-10-11", -40).title);
        assertEquals("أكتوبر 2027", CalendarModel.render(data(), "2026-10-11", 12).title);
        assertFalse(CalendarModel.render(data(), "2026-10-11", -12).canPrev);
        assertFalse(CalendarModel.render(data(), "2026-10-11", 12).canNext);
        assertTrue(CalendarModel.render(data(), "2026-10-11", 0).canNext);
        // يناير: السنة تنتقل
        assertEquals("يناير 2027", CalendarModel.render(data(), "2026-12-20", 1).title);
    }

    @Test public void missingDataIsSafe() {
        CalendarModel.State s = CalendarModel.render(null, "2026-10-11", 0);
        assertFalse(s.hasData);
        assertEquals(CalendarModel.CELLS, s.cells.length);
        assertEquals(0, s.cells[4].type);
        CalendarModel.State bad = CalendarModel.render("c1;garbage;2026-10-01,", "2026-10-11", 0);
        assertFalse(bad.hasData);
    }

    @Test public void hijriDateLineAndCellDay() {
        String d = "c1;2026-10-11,a,6,7,1440;2026-10-12,a,7,7,1440;2026-10-31,o,26,8,1440;2026-10-01,m,29,6,1440;";
        CalendarModel.State s = CalendarModel.render(d, "2026-10-11", 0);
        assertEquals("جمادى الآخرة – شعبان 1440 هـ", s.dateLine);
        assertEquals("6", s.hDay);
        assertEquals("رجب 1440", s.hMonthYear);
        assertEquals("11", s.gDay);
        assertEquals("أكتوبر 2026", s.gMonthYear);
        assertEquals("الأحد", s.weekday);
        assertEquals("29", s.cells[4].hijri);       // 1 أكتوبر
        assertEquals("", s.cells[5].hijri);          // 2 أكتوبر بلا بيانات هجرية
        CalendarModel.State n = CalendarModel.render(d, "2026-10-11", 1);
        assertEquals("", n.dateLine);                // لا بيانات هجرية لأول/آخر نوفمبر
        assertEquals("6", n.hDay);                   // صندوق اليوم دائماً لليوم الحالي مهما تصفحتَ
        CalendarModel.State old = CalendarModel.render("c1;2026-10-11,a;", "2026-10-11", 0);
        assertEquals("", old.dateLine);              // صيغة قديمة بلا هجري تبقى صالحة
        assertEquals("", old.hDay);
    }

    @Test public void extrasParsedFromNineFieldRecords() {
        String d = "c1;2026-10-11,a,6,7,1440,4,1,1,10b981:ec4899;2026-10-12,m,7,7,1440,0,0,0,;";
        CalendarModel.State s = CalendarModel.render(d, "2026-10-11", 0);
        CalendarModel.Cell c = s.cells[14]; // 11 أكتوبر 2026: 1 أكتوبر خميس (الخانة 4) فاليوم 11 الخانة 14
        assertEquals("2026-10-11", c.key);
        assertEquals("4", c.ot);
        assertEquals("1", c.sh);
        assertTrue(c.vac);
        assertEquals(2, c.strips.length);
        assertEquals(0xFF10B981, c.strips[0]);
        CalendarModel.Cell n = s.cells[15];
        assertEquals("", n.ot);
        assertFalse(n.vac);
        assertEquals(0, n.strips.length);
    }

    @Test public void planAdaptsToWidgetSize() {
        CalendarModel.Plan big = CalendarModel.plan(340, 560, 5);   // محتوى كامل
        assertTrue(big.strip);
        assertTrue(big.legend);
        assertTrue(big.cellH >= 112 && big.cellH <= 121);            // مربعة (حتى +8%)
        CalendarModel.Plan mid = CalendarModel.plan(340, 400, 5);   // بلا شريط الراتب
        assertFalse(mid.strip);
        assertTrue(mid.legend);
        CalendarModel.Plan small = CalendarModel.plan(340, 300, 5); // لا يتسع: خانات أقصر لا أطول
        assertFalse(small.strip);
        assertFalse(small.legend);
        assertTrue(small.cellH < 112 && small.cellH >= 56);
        for (int h = 150; h < 800; h += 50) assertTrue(CalendarModel.plan(340, h, 6).cellH <= 121);
        assertTrue(CalendarModel.plan(340, 700, 5).panel);   // ارتفاع زائد: بطاقة اليوم لا فراغ
        assertFalse(CalendarModel.plan(340, 300, 5).panel);
    }

    @Test public void emptyWeekRowsAreCounted() {
        // أكتوبر 2026: يبدأ الخميس وفيه 31 يوماً → 5 صفوف
        assertEquals(5, CalendarModel.render(data(), "2026-10-11", 0).rows);
        // فبراير 2026 يبدأ الأحد وفيه 28 يوماً → 4 صفوف بالضبط
        assertEquals(4, CalendarModel.render(null, "2026-02-10", 0).rows);
        // نوفمبر 2026 يبدأ الأحد وفيه 30 يوماً → 5 صفوف
        assertEquals(5, CalendarModel.render(null, "2026-11-10", 0).rows);
    }
}
