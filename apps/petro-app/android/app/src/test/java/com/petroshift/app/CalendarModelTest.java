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
        assertEquals("أكتوبر ٢٠٢٦", s.title);
        // 1 أكتوبر 2026 خميس → الخانة 4 (الأحد=0)
        assertFalse(s.cells[3].inMonth);
        assertTrue(s.cells[4].inMonth);
        assertEquals("١", s.cells[4].text);
        int inMonth = 0; for (CalendarModel.Cell c : s.cells) if (c.inMonth) inMonth++;
        assertEquals(31, inMonth);
        assertTrue(s.hasData);
    }

    @Test public void todayAndStates() {
        CalendarModel.State s = CalendarModel.render(data(), "2026-10-11", 0);
        CalendarModel.Cell today = s.cells[4 + 10];
        assertEquals("١١", today.text);
        assertTrue(today.today);
        assertEquals(CalendarModel.NOW, today.state);
        assertEquals(CalendarModel.PAST, s.cells[4].state);
        assertEquals(CalendarModel.FUTURE, s.cells[4 + 20].state);
    }

    @Test public void navigationClampedAndTitles() {
        assertEquals("سبتمبر ٢٠٢٦", CalendarModel.render(data(), "2026-10-11", -1).title);
        assertEquals("نوفمبر ٢٠٢٦", CalendarModel.render(data(), "2026-10-11", 1).title);
        assertEquals(CalendarModel.render(data(), "2026-10-11", -1).title, CalendarModel.render(data(), "2026-10-11", -9).title);
        assertFalse(CalendarModel.render(data(), "2026-10-11", -1).canPrev);
        assertTrue(CalendarModel.render(data(), "2026-10-11", 0).canNext);
        // يناير: السنة تنتقل
        assertEquals("يناير ٢٠٢٧", CalendarModel.render(data(), "2026-12-20", 1).title);
    }

    @Test public void missingDataIsSafe() {
        CalendarModel.State s = CalendarModel.render(null, "2026-10-11", 0);
        assertFalse(s.hasData);
        assertEquals(CalendarModel.CELLS, s.cells.length);
        assertEquals(0, s.cells[4].type);
        CalendarModel.State bad = CalendarModel.render("c1;garbage;2026-10-01,", "2026-10-11", 0);
        assertFalse(bad.hasData);
    }
}
