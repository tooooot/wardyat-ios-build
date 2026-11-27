package com.petroshift.app;

/** ألوان تصميم التطبيق (index.css) للويدجت: فاتح وداكن. تُستعمل لرسم الخانات والنصوص؛ الخلفيات في drawable app_*. */
final class AppTokens {
    final boolean dark;
    final int fg, muted, primary, destructive, salary, background;
    final int[] cellBg, cellFg, legendFg;   // [m, a, n, o]
    final int bgRes, stripRes, stripCellRes, cardRes, bandRes, wdRes, gridRes;
    final int[] pillRes;

    private AppTokens(boolean dark) {
        this.dark = dark;
        if (dark) {
            fg = 0xFFF0F2F5; muted = 0xFF8A99A8; primary = 0xFF39C697; destructive = 0xFFC63939; salary = 0xFF34B288; background = 0xFF131520;
            cellBg = new int[]{0xFF3B2219, 0xFF482119, 0xFF222250, 0xFF1F2937};
            cellFg = new int[]{0xFFFDE68A, 0xFFFED7AA, 0xFFA5B4FC, 0xFF9CA3AF};
            legendFg = new int[]{0xFFFCD34D, 0xFF6EE7B7, 0xFFA5B4FC, 0xFF9CA3AF};
            bgRes = R.drawable.app_bg_dk; stripRes = R.drawable.app_strip_dk; stripCellRes = R.drawable.app_strip_cell_dk;
            cardRes = R.drawable.app_card_dk; bandRes = R.drawable.app_band_dk; wdRes = R.drawable.app_wd_dk; gridRes = R.drawable.app_grid_dk;
            pillRes = new int[]{R.drawable.app_pill_m_dk, R.drawable.app_pill_a_dk, R.drawable.app_pill_n_dk, R.drawable.app_pill_o_dk};
        } else {
            fg = 0xFF2B303B; muted = 0xFF737B8C; primary = 0xFF2EB88A; destructive = 0xFFD74242; salary = 0xFF34B288; background = 0xFFF8FAFC;
            cellBg = new int[]{0xFFFEF3C7, 0xFFFED7AA, 0xFFE0E7FF, 0xFFF3F4F6};
            cellFg = new int[]{0xFFB45309, 0xFFC2410C, 0xFF4338CA, 0xFF6B7280};
            legendFg = new int[]{0xFFD97706, 0xFFEA580C, 0xFF4F46E5, 0xFF4B5563};
            bgRes = R.drawable.app_bg; stripRes = R.drawable.app_strip; stripCellRes = R.drawable.app_strip_cell;
            cardRes = R.drawable.app_card; bandRes = R.drawable.app_band; wdRes = R.drawable.app_wd; gridRes = R.drawable.app_grid;
            pillRes = new int[]{R.drawable.app_pill_m, R.drawable.app_pill_a, R.drawable.app_pill_n, R.drawable.app_pill_o};
        }
    }

    private static final AppTokens LIGHT = new AppTokens(false), DARK = new AppTokens(true);

    /** التطبيق له مظهران: فاتح وداكن. ثيما «داكن» و«زجاجي» تأخذان الداكن، والباقي الفاتح. */
    static AppTokens of(WidgetTheme th) { return (th == WidgetTheme.DARK || th == WidgetTheme.GLASS) ? DARK : LIGHT; }
}
