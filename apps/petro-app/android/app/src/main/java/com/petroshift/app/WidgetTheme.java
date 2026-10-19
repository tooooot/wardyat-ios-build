package com.petroshift.app;

/** ثيمات الويدجت: خلفية + ألوان النص. تُختار من إعدادات التطبيق وتُحفظ في SharedPreferences. */
public final class WidgetTheme {
    public final String id;
    public final int bgRes;
    public final int primary, secondary, accent;
    /** لون رقم اليوم في الخانات: ماضٍ، الآن، قادم */
    public final int[] cellText;

    private WidgetTheme(String id, int bgRes, int primary, int secondary, int accent, int past, int future) {
        this.id = id; this.bgRes = bgRes; this.primary = primary; this.secondary = secondary; this.accent = accent;
        this.cellText = new int[]{past, 0xFFFFFFFF, future};
    }

    public static final WidgetTheme PETRO = new WidgetTheme("petro", R.drawable.widget_bg_petro, 0xFF111827, 0xFF4B5563, 0xFF1A8754, 0xFF9CA3AF, 0xFF374151);
    public static final WidgetTheme DARK = new WidgetTheme("dark", R.drawable.widget_bg_dark, 0xFFF9FAFB, 0xFFD1D5DB, 0xFF3CC285, 0xFF9CA3AF, 0xFF1F2937);
    public static final WidgetTheme OCEAN = new WidgetTheme("ocean", R.drawable.widget_bg_ocean, 0xFF0C2A43, 0xFF38617F, 0xFF0369A1, 0xFF8AA6BC, 0xFF0C2A43);
    public static final WidgetTheme SUNSET = new WidgetTheme("sunset", R.drawable.widget_bg_sunset, 0xFF431407, 0xFF7C4A2D, 0xFFC2410C, 0xFFB08A74, 0xFF431407);
    public static final WidgetTheme GLASS = new WidgetTheme("glass", R.drawable.widget_bg_glass, 0xFFFFFFFF, 0xFFE5E7EB, 0xFF6EE7B7, 0xFFB6BDC8, 0xFF111827);

    public static final WidgetTheme[] ALL = {PETRO, DARK, OCEAN, SUNSET, GLASS};

    public static WidgetTheme byId(String id) {
        for (WidgetTheme t : ALL) if (t.id.equals(id)) return t;
        return PETRO;
    }
}
