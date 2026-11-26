package com.petroshift.app;

import static org.junit.Assert.*;

import org.junit.Test;

public class TopModelTest {
    @Test public void nextDaysPicksNearestFutureDate() {
        String top = "t1;s=2026-11-10,2026-12-28;k=2026-11-08";
        assertEquals(3, TopModel.nextDays(top, 's', "2026-11-07"));
        assertEquals(1, TopModel.nextDays(top, 'k', "2026-11-07"));
        assertEquals(0, TopModel.nextDays(top, 'k', "2026-11-08"));
        assertEquals(32, TopModel.nextDays("t1;s=2026-12-28", 's', "2026-11-26"));
    }

    @Test public void pastOrMissingIsMinusOne() {
        assertEquals(-1, TopModel.nextDays("t1;s=2026-11-01", 's', "2026-11-26"));
        assertEquals(-1, TopModel.nextDays("t1;s=2026-11-10", 'k', "2026-11-07"));
        assertEquals(-1, TopModel.nextDays(null, 's', "2026-11-07"));
        assertEquals(-1, TopModel.nextDays("junk", 's', "2026-11-07"));
    }

    @Test public void labels() {
        assertEquals("اليوم", TopModel.label(0));
        assertEquals("يوم واحد", TopModel.label(1));
        assertEquals("3 أيام", TopModel.label(3));
        assertEquals("—", TopModel.label(-1));
    }
}
