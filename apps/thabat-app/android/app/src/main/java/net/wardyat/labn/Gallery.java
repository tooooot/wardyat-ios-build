package net.wardyat.labn;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.*;

/** معرض نظام التصميم: كل مكوّنات ثبات الأصلية في شاشة واحدة للمراجعة. */
public class Gallery extends Activity {
    private int dp(float v) { return Ds.dp(this, v); }
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Ds.init(this);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); root.setBackgroundColor(Ds.BG);
        LinearLayout steps = Ds.steps(this, 5); Ds.setSteps(steps, 2, true);
        root.addView(Ds.topBar(this, Ds.Icon.BACK, v -> finish(), steps, null), new LinearLayout.LayoutParams(-1, -2));
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setPadding(0, dp(14), 0, dp(20));
        ScrollView sv = new ScrollView(this); sv.setVerticalScrollBarEnabled(false); sv.addView(col); root.addView(sv, new LinearLayout.LayoutParams(-1, 0, 1f));

        col.addView(sec("العنوان والنص"));
        LinearLayout c1 = Ds.card(this); c1.addView(Ds.title(this, "اخْتَرْ قِطْعَةً")); c1.addView(Ds.label(this, "نص عادي بخط Readex للواجهة، وهذا نص خافت للتوضيح.", true));
        TextView read = new TextView(this); read.setTypeface(Ds.NASKH); read.setTextSize(Ds.T_READ); read.setTextColor(Ds.INK); read.setLineSpacing(0, 1.85f); read.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        android.text.SpannableStringBuilder sb = new android.text.SpannableStringBuilder("قَلْ هُوَ اللَّهُ أَحَدٌ  اللَّهُ الصَّمَدُ  لَمْ يَلِدْ");
        read.setText(sb); c1.addView(read); col.addView(c1);

        col.addView(sec("حالات الكلمة"));
        LinearLayout c2 = Ds.card(this); TextView st = new TextView(this); st.setTypeface(Ds.NASKH); st.setTextSize(Ds.T_READ); st.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); st.setLineSpacing(0, 1.7f);
        android.text.SpannableStringBuilder s2 = new android.text.SpannableStringBuilder(); String[] w = {"صحيحة", "مشكوك", "خطأ", "الحالية", "لم تُقرأ"}; int[] cols = {Ds.OK, Ds.DOUBT, Ds.BAD, Ds.INK, Ds.INK};
        for (int i = 0; i < w.length; i++) { int a = s2.length(); s2.append(w[i]).append("  "); s2.setSpan(new android.text.style.ForegroundColorSpan(cols[i]), a, a + w[i].length(), 0); if (i == 3) s2.setSpan(new android.text.style.BackgroundColorSpan(Ds.ACCSOFT), a, a + w[i].length(), 0); if (i == 3) s2.setSpan(new android.text.style.UnderlineSpan(), a, a + w[i].length(), 0); if (i == 1 || i == 2) s2.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), a, a + w[i].length(), 0); }
        st.setText(s2); c2.addView(st); col.addView(c2);

        col.addView(sec("الأزرار"));
        LinearLayout r1 = new LinearLayout(this); r1.addView(Ds.button(this, "ابدأ", Ds.Kind.PRIMARY, null), Ds.weight(this)); r1.addView(Ds.button(this, "ثانوي", Ds.Kind.SECONDARY, null), Ds.weight(this)); col.addView(r1);
        LinearLayout r2 = new LinearLayout(this); r2.setPadding(0, dp(10), 0, 0); r2.addView(Ds.button(this, "صحيح", Ds.Kind.OK, null), Ds.weight(this)); r2.addView(Ds.button(this, "إنهاء", Ds.Kind.BAD, null), Ds.weight(this)); r2.addView(Ds.button(this, "تلميح", Ds.Kind.TEAL, null), Ds.weight(this)); col.addView(r2);
        LinearLayout r3 = new LinearLayout(this); r3.setPadding(0, dp(10), 0, 0); TextView off = Ds.button(this, "معطّل", Ds.Kind.PRIMARY, null); Ds.disable(off, true); r3.addView(off, Ds.weight(this)); col.addView(r3);

        col.addView(sec("الشرائح"));
        LinearLayout ch = new LinearLayout(this); ch.setGravity(Gravity.CENTER); for (String s : new String[]{"عربي", "English", "قرآن"}) { TextView c = Ds.chip(this, s, s.equals("عربي"), null); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2); p.setMargins(dp(5), 0, dp(5), 0); ch.addView(c, p); } col.addView(ch);

        col.addView(sec("الأيقونات"));
        LinearLayout ic = new LinearLayout(this); ic.setBackground(Ds.box(this, Ds.CARD, Ds.LINE, 24)); ic.setPadding(dp(12), dp(14), dp(12), dp(14)); ic.setGravity(Gravity.CENTER);
        for (Ds.Icon i : Ds.Icon.values()) { ImageView v = Ds.icon(this, i, 26, i == Ds.Icon.STAR ? Ds.HL : (i == Ds.Icon.CHECK ? Ds.OK : Ds.INK)); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(26), dp(26)); p.setMargins(dp(4), 0, dp(4), 0); ic.addView(v, p); }
        col.addView(ic);

        col.addView(sec("شريط الأخبار والتهجئة"));
        TextView tk = Ds.ticker(this); tk.setText("🎙  نسمعك… دخلت المتجر مع أخي"); col.addView(tk, new LinearLayout.LayoutParams(-1, dp(44)));
        LinearLayout sp = new LinearLayout(this); sp.setOrientation(LinearLayout.VERTICAL); sp.setBackground(Ds.box(this, Ds.ACCSOFT, Ds.LINE, 20)); sp.setPadding(dp(14), dp(10), dp(14), dp(10));
        TextView sw = new TextView(this); sw.setText("حِذَاء"); sw.setTypeface(Ds.NASKH_B); sw.setTextSize(28); sw.setTextColor(Ds.INK); sw.setGravity(Gravity.CENTER); sp.addView(sw);
        LinearLayout.LayoutParams spp = new LinearLayout.LayoutParams(-1, -2); spp.setMargins(0, dp(10), 0, 0); col.addView(sp, spp);

        setContentView(root);
        root.setOnApplyWindowInsetsListener((v, ins) -> { v.setPadding(dp(16), ins.getSystemWindowInsetTop() + dp(10), dp(16), ins.getSystemWindowInsetBottom() + dp(10)); return ins; });
        root.requestApplyInsets();
    }
    private TextView sec(String s) { TextView t = Ds.label(this, s, true); t.setTextSize(Ds.T_SMALL); t.setPadding(dp(4), dp(18), dp(4), dp(6)); return t; }
}
