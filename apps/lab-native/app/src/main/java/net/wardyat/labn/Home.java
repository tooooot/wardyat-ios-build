package net.wardyat.labn;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.*;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Set;

/** شاشات انطلاقة الأصلية (الجزء 1): اختيار الولد، الرئيسية، اختيار القطعة. تقرأ من خادم انطلاقة نفسه ومن المحتوى المضمّن. */
public class Home extends Activity {
    private static final String BASE = "https://talaqa.wardyat.net";
    private FrameLayout host; private JSONObject kid, content, contentEn; private String kidId; private int screen = 0;
    private int dp(float v) { return Ds.dp(this, v); }
    private static final String[] AR_DIG = {"٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"};
    private static String ar(String s) { StringBuilder b = new StringBuilder(); for (char c : s.toCharArray()) b.append(c >= '0' && c <= '9' ? AR_DIG[c - '0'] : String.valueOf(c)); return b.toString(); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Ds.init(this);
        host = new FrameLayout(this); host.setBackgroundColor(Ds.BG); setContentView(host);
        host.setOnApplyWindowInsetsListener((v, ins) -> { v.setPadding(dp(16), ins.getSystemWindowInsetTop() + dp(10), dp(16), ins.getSystemWindowInsetBottom() + dp(10)); return ins; });
        try { content = new JSONObject(asset("content.json")); contentEn = new JSONObject(asset("content_en.json")); } catch (Exception e) { toast("المحتوى المضمّن تالف"); }
        showChooser();
    }
    private String asset(String n) throws Exception { InputStream in = getAssets().open(n); byte[] b = new byte[in.available()]; in.read(b); in.close(); return new String(b, "UTF-8"); }
    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
    private static String get(String path) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + path).openConnection(); c.setConnectTimeout(8000); c.setReadTimeout(12000);
        try (InputStream in = c.getInputStream()) { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] bb = new byte[8192]; int n; while ((n = in.read(bb)) > 0) o.write(bb, 0, n); return o.toString("UTF-8"); }
    }
    private void setScreen(View v, int id) { screen = id; host.removeAllViews(); host.addView(v, new FrameLayout.LayoutParams(-1, -1)); }
    @Override public void onBackPressed() { if (screen == 2) showHome(); else if (screen == 1) showChooser(); else super.onBackPressed(); }

    // ── 1) اختيار الولد ──
    private void showChooser() {
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER_HORIZONTAL); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        TextView t = Ds.title(this, "انطلاقة"); t.setTextSize(46); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(40), 0, 0); col.addView(t);
        TextView s = Ds.label(this, "مَنِ الَّذِي سَيَقْرَأُ الْيَوْمَ؟", true); s.setTextSize(20); s.setGravity(Gravity.CENTER); s.setPadding(0, dp(6), 0, dp(24)); col.addView(s);
        final LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); col.addView(list, new LinearLayout.LayoutParams(-1, 0, 1f));
        TextView lab = Ds.button(this, "المختبر (تجربة التفريغ)", Ds.Kind.SECONDARY, v -> startActivity(new Intent(this, Main.class))); col.addView(lab, new LinearLayout.LayoutParams(-1, -2));
        TextView load = Ds.label(this, "…جارٍ التحميل", true); load.setGravity(Gravity.CENTER); list.addView(load);
        setScreen(col, 0);
        new Thread(() -> {
            try {
                final JSONArray ks = new JSONArray(get("/api/kids"));
                runOnUiThread(() -> {
                    list.removeAllViews();
                    for (int i = 0; i < ks.length(); i++) {
                        final JSONObject k = ks.optJSONObject(i); if (k == null) continue;
                        LinearLayout card = new LinearLayout(this); card.setOrientation(LinearLayout.HORIZONTAL); card.setGravity(Gravity.CENTER_VERTICAL); card.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
                        card.setBackground(Ds.box(this, Ds.CARD, Ds.LINE, 30)); card.setPadding(dp(18), dp(16), dp(18), dp(16));
                        TextView av = new TextView(this); av.setText("★"); av.setTextSize(28); av.setTextColor(Color.WHITE); av.setGravity(Gravity.CENTER);
                        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setShape(android.graphics.drawable.GradientDrawable.OVAL); g.setColor("b".equals(k.optString("track")) ? Color.parseColor("#1F6F5C") : Ds.ACC); av.setBackground(g);
                        card.addView(av, new LinearLayout.LayoutParams(dp(64), dp(64)));
                        LinearLayout tx = new LinearLayout(this); tx.setOrientation(LinearLayout.VERTICAL); tx.setPadding(dp(16), 0, dp(16), 0);
                        TextView nm = Ds.title(this, k.optString("name")); nm.setTextSize(28); tx.addView(nm);
                        if ("en".equals(k.optString("lang"))) { TextView en = Ds.label(this, "English", true); en.setLayoutDirection(View.LAYOUT_DIRECTION_LTR); tx.addView(en); }
                        card.addView(tx, new LinearLayout.LayoutParams(0, -2, 1f));
                        card.setClickable(true); card.setOnClickListener(v -> { kidId = k.optString("id"); loadKid(); });
                        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.setMargins(0, 0, 0, dp(14)); list.addView(card, p);
                    }
                });
            } catch (Exception e) { runOnUiThread(() -> { list.removeAllViews(); TextView er = Ds.label(this, "تعذّر الاتصال بالخادم", true); er.setGravity(Gravity.CENTER); list.addView(er); TextView re = Ds.button(this, "إعادة المحاولة", Ds.Kind.PRIMARY, v -> showChooser()); list.addView(re); }); }
        }).start();
    }
    private void loadKid() {
        new Thread(() -> {
            try { final JSONObject k = new JSONObject(get("/api/kid/" + kidId)); kid = k; runOnUiThread(this::showHome); }
            catch (Exception e) { runOnUiThread(() -> toast("تعذّر تحميل بيانات الولد")); }
        }).start();
    }
    private boolean en() { return kid != null && "en".equals(kid.optString("lang")); }
    private JSONArray items() { try { return (en() ? contentEn : content).getJSONObject("kids").getJSONArray(kid.optString("track", "a")); } catch (Exception e) { return new JSONArray(); } }
    private Set<String> doneSet() { Set<String> s = new HashSet<>(); JSONArray d = kid.optJSONArray("done"); if (d != null) for (int i = 0; i < d.length(); i++) s.add(d.optString(i)); return s; }
    private JSONObject nextItem() {
        JSONArray it = items(); Set<String> done = doneSet(); int lv = kid.optInt("level", 1); JSONObject any = null, first = null;
        for (int i = 0; i < it.length(); i++) { JSONObject o = it.optJSONObject(i); if (first == null) first = o; if (!done.contains(o.optString("id")) && o.optInt("l") >= lv) return o; if (any == null && !done.contains(o.optString("id"))) any = o; }
        return any != null ? any : first;
    }

    // ── 2) الرئيسية ──
    private void showHome() {
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        LinearLayout trail = new LinearLayout(this); trail.setGravity(Gravity.CENTER_VERTICAL);
        TextView lv = chip("المستوى " + ar(String.valueOf(kid.optInt("level", 1)))); trail.addView(lv);
        int streak = kid.optInt("streak"); if (streak > 0) { LinearLayout f = new LinearLayout(this); f.setGravity(Gravity.CENTER_VERTICAL); f.setBackground(Ds.box(this, Ds.CARD, Ds.LINE, 999)); f.setPadding(dp(12), dp(5), dp(12), dp(5)); f.addView(Ds.icon(this, Ds.Icon.STAR, 18, Ds.ACC)); TextView n = Ds.label(this, " " + ar(String.valueOf(streak)), false); n.setTextSize(16); f.addView(n); LinearLayout.LayoutParams fp = new LinearLayout.LayoutParams(-2, -2); fp.setMargins(dp(6), 0, 0, 0); trail.addView(f, fp); }
        col.addView(Ds.topBar(this, Ds.Icon.BACK, v -> showChooser(), null, trail), new LinearLayout.LayoutParams(-1, -2));
        LinearLayout mid = new LinearLayout(this); mid.setOrientation(LinearLayout.VERTICAL); mid.setGravity(Gravity.CENTER);
        String[] g = "a".equals(kid.optString("track")) ? new String[]{"يَا بَطَل", "يَا نَجْم", "يَا شَاطِر"} : new String[]{"أَهْلًا", "مَرْحَبًا", "يَوْمٌ سَعِيد"};
        TextView h = Ds.title(this, kid.optString("name") + "، " + g[java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_MONTH) % 3]); h.setTextSize(36); h.setGravity(Gravity.CENTER); mid.addView(h);
        mid.addView(dots(), dotsLp());
        final boolean placed = kid.optBoolean("placed"), doneToday = kid.optBoolean("doneToday");
        if (!placed) { LinearLayout c = Ds.card(this); TextView t = Ds.label(this, "نَقْرَأُ ثَلَاثَ قِطَعٍ قَصِيرَةٍ لِنَعْرِفَ مُسْتَوَاكَ.", false); t.setTextSize(20); t.setLineSpacing(0, 1.5f); t.setGravity(Gravity.CENTER); c.addView(t); mid.addView(c, cardLp()); }
        else if (doneToday) { LinearLayout c = Ds.card(this); c.setGravity(Gravity.CENTER_HORIZONTAL); ImageView st = Ds.icon(this, Ds.Icon.STAR, 56, Color.parseColor("#F5B301")); c.addView(st, new LinearLayout.LayoutParams(dp(56), dp(56))); TextView t = Ds.title(this, "أَنْهَيْتَ تَمْرِينَ الْيَوْمِ"); t.setTextSize(24); t.setGravity(Gravity.CENTER); c.addView(t); TextView s = Ds.label(this, "إِنْ أَرَدْتَ قِطْعَةً إِضَافِيَّةً فَهَذَا رَائِعٌ", true); s.setGravity(Gravity.CENTER); c.addView(s); mid.addView(c, cardLp()); }
        col.addView(mid, new LinearLayout.LayoutParams(-1, 0, 1f));
        TextView go = Ds.button(this, doneToday ? "قِطْعَةٌ إِضَافِيَّة" : "ابْدَأ", Ds.Kind.PRIMARY, v -> read(nextItem())); go.setTextSize(24); go.setMinHeight(dp(72)); col.addView(go, new LinearLayout.LayoutParams(-1, -2));
        TextView pk = Ds.button(this, "اخْتَرْ قِطْعَةً أُخْرَى", Ds.Kind.SECONDARY, v -> showPicker()); LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(-1, -2); pp.setMargins(0, dp(12), 0, dp(4)); col.addView(pk, pp);
        setScreen(col, 1);
    }
    private TextView chip(String s) { return Ds.chip(this, s, false, null); }
    private LinearLayout.LayoutParams cardLp() { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.setMargins(dp(4), dp(22), dp(4), 0); return p; }
    private LinearLayout.LayoutParams dotsLp() { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2); p.setMargins(0, dp(16), 0, 0); return p; }
    /** آخر 7 أيام: نقطة مضيئة لكل يوم قرأ فيه. */
    private LinearLayout dots() {
        LinearLayout d = new LinearLayout(this); d.setGravity(Gravity.CENTER); Set<String> days = new HashSet<>(); JSONArray r = kid.optJSONArray("recent"); if (r != null) for (int i = 0; i < r.length(); i++) { JSONObject o = r.optJSONObject(i); if (o != null) days.add(o.optString("date")); }
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US); f.setTimeZone(java.util.TimeZone.getTimeZone("GMT+3"));
        for (int i = 6; i >= 0; i--) { String day = f.format(new java.util.Date(System.currentTimeMillis() - i * 86400000L)); View v = new View(this); android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setShape(android.graphics.drawable.GradientDrawable.OVAL); g.setColor(days.contains(day) ? Ds.ACC2 : Ds.LINE); v.setBackground(g); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(22), dp(22)); p.setMargins(dp(4), 0, dp(4), 0); d.addView(v, p); }
        return d;
    }

    // ── 3) اختيار القطعة ──
    private void showPicker() {
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        LinearLayout bar = new LinearLayout(this); bar.setGravity(Gravity.CENTER_VERTICAL); bar.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        bar.addView(Ds.iconButton(this, Ds.Icon.BACK, v -> showHome()), new LinearLayout.LayoutParams(dp(48), dp(48)));
        TextView t = Ds.title(this, "اخْتَرْ قِطْعَةً"); t.setGravity(Gravity.CENTER); bar.addView(t, new LinearLayout.LayoutParams(0, -2, 1f)); bar.addView(new View(this), new LinearLayout.LayoutParams(dp(48), dp(48)));
        col.addView(bar);
        ScrollView sv = new ScrollView(this); sv.setVerticalScrollBarEnabled(false); LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); list.setPadding(0, dp(14), 0, dp(10)); sv.addView(list);
        Set<String> done = doneSet(); JSONArray it = items();
        for (int i = 0; i < it.length(); i++) {
            final JSONObject o = it.optJSONObject(i); boolean dn = done.contains(o.optString("id"));
            LinearLayout row = new LinearLayout(this); row.setGravity(Gravity.CENTER_VERTICAL); row.setLayoutDirection(en() ? View.LAYOUT_DIRECTION_LTR : View.LAYOUT_DIRECTION_RTL); row.setBackground(Ds.box(this, dn ? Color.parseColor("#EEF6EF") : Ds.CARD, dn ? Ds.OK : Ds.LINE, 20)); row.setPadding(dp(14), dp(12), dp(14), dp(12)); row.setClickable(true);
            TextView lv = new TextView(this); lv.setText(ar(String.valueOf(o.optInt("l")))); lv.setTypeface(Ds.READEX); lv.setTextColor(Ds.ACC); lv.setTextSize(17); lv.setGravity(Gravity.CENTER); android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setShape(android.graphics.drawable.GradientDrawable.OVAL); g.setColor(Ds.ACCSOFT); lv.setBackground(g); row.addView(lv, new LinearLayout.LayoutParams(dp(38), dp(38)));
            TextView nm = new TextView(this); nm.setText(o.optString("t")); nm.setTypeface(en() ? Ds.READEX_EN : Ds.NASKH_B); nm.setTextSize(22); nm.setTextColor(Ds.INK); nm.setPadding(dp(12), 0, dp(12), 0); row.addView(nm, new LinearLayout.LayoutParams(0, -2, 1f));
            TextView sm = Ds.label(this, dn ? "قَرَأْتَهَا" : ar(String.valueOf(o.optInt("n"))) + " كَلِمَة", true); sm.setTextSize(Ds.T_SMALL); if (dn) sm.setTextColor(Ds.OK); row.addView(sm);
            row.setOnClickListener(v -> read(o)); LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, -2); rp.setMargins(0, 0, 0, dp(10)); list.addView(row, rp);
        }
        col.addView(sv, new LinearLayout.LayoutParams(-1, 0, 1f));
        setScreen(col, 2);
    }

    // ── القراءة: تفتح شاشة القراءة بالقطعة المختارة ──
    private void read(JSONObject it) {
        Intent i = new Intent(this, Main.class); i.putExtra("item_id", it.optString("id")); i.putExtra("item_title", it.optString("t")); i.putExtra("item_text", it.optString("x")); i.putExtra("lang", en() ? "en-US" : "ar-SA"); i.putExtra("kid", kidId);
        startActivity(i);
    }
}
