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
    static String BASE = "https://talaqa.wardyat.net";
    private FrameLayout host; private JSONObject kid, content, contentEn; private String kidId; private int screen = 0;
    private int dp(float v) { return Ds.dp(this, v); }
    private static final String[] AR_DIG = {"٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"};
    private static String ar(String s) { StringBuilder b = new StringBuilder(); for (char c : s.toCharArray()) b.append(c >= '0' && c <= '9' ? AR_DIG[c - '0'] : String.valueOf(c)); return b.toString(); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Ds.init(this);
        if (getIntent().getStringExtra("base") != null) BASE = getIntent().getStringExtra("base");   // للاختبار الآلي على خادم محلي
        host = new FrameLayout(this); host.setBackgroundColor(Ds.BG); setContentView(host); if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 6);
        host.setOnApplyWindowInsetsListener((v, ins) -> { v.setPadding(dp(16), ins.getSystemWindowInsetTop() + dp(10), dp(16), ins.getSystemWindowInsetBottom() + dp(10)); return ins; });
        try { content = new JSONObject(asset("content.json")); contentEn = new JSONObject(asset("content_en.json")); } catch (Exception e) { toast("المحتوى المضمّن تالف"); }
        String tok = getIntent().getStringExtra("tok");
        if (tok != null) { embedded = true; setResult(RESULT_OK); openToken(tok); } else showChooser();
    }
    private boolean embedded = false;
    /** من ثبات: رابط رمز الولد (…/?t=…) يُحوَّل إلى ملف الولد في طلاقة دون شاشة اختيار. */
    private void openToken(final String url) {
        TextView load = Ds.label(this, "…جارٍ التحميل", true); load.setGravity(Gravity.CENTER); setScreen(load, 9);
        new Thread(() -> {
            try {
                java.net.URL u = new java.net.URL(url); BASE = u.getProtocol() + "://" + u.getAuthority();
                HttpURLConnection c = (HttpURLConnection) u.openConnection(); c.setInstanceFollowRedirects(false); c.setConnectTimeout(8000); c.setReadTimeout(12000);
                String loc = c.getHeaderField("Location"); int code = c.getResponseCode();
                if (loc == null || !loc.contains("/k/")) throw new Exception("http " + code);
                kidId = loc.substring(loc.indexOf("/k/") + 3).split("[?#]")[0];
                runOnUiThread(this::loadKid);
            } catch (Exception e) { runOnUiThread(() -> { toast("تعذّر فتح انطلاقة، حاول مرة أخرى"); finish(); }); }
        }).start();
    }
    private String asset(String n) throws Exception { InputStream in = getAssets().open(n); byte[] b = new byte[in.available()]; in.read(b); in.close(); return new String(b, "UTF-8"); }
    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
    private static String get(String path) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + path).openConnection(); c.setConnectTimeout(8000); c.setReadTimeout(12000);
        try (InputStream in = c.getInputStream()) { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] bb = new byte[8192]; int n; while ((n = in.read(bb)) > 0) o.write(bb, 0, n); return o.toString("UTF-8"); }
    }
    private void setScreen(View v, int id) { screen = id; host.removeAllViews(); host.addView(v, new FrameLayout.LayoutParams(-1, -1)); }
    @Override public void onBackPressed() { if (embedded && (screen == 4 || screen == 0)) finish(); else if (screen == 2) showHome(); else if (screen == 1) showChooser(); else if (screen >= 3) showHome(); else super.onBackPressed(); }

    // ── 1) اختيار الولد ──
    private void showChooser() {
        if (embedded) { finish(); return; }
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER_HORIZONTAL); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        TextView t = Ds.title(this, "انطلاقة"); t.setTextSize(46); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(40), 0, 0); col.addView(t);
        TextView s = Ds.label(this, "مَنِ الَّذِي سَيَقْرَأُ الْيَوْمَ؟", true); s.setTextSize(20); s.setGravity(Gravity.CENTER); s.setPadding(0, dp(6), 0, dp(24)); col.addView(s);
        final LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); col.addView(list, new LinearLayout.LayoutParams(-1, 0, 1f));
        TextView til = Ds.button(this, "التلاوة (المصحف)", Ds.Kind.TEAL, v -> startActivity(new Intent(this, Tilawa.class))); LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(-1, -2); tlp.setMargins(0, 0, 0, dp(12)); col.addView(til, tlp);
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
            try { final JSONObject k = new JSONObject(get("/api/kid/" + kidId)); kid = k; runOnUiThread(() -> safe(this::showHome)); }
            catch (Exception e) { runOnUiThread(() -> toast("تعذّر تحميل بيانات الولد")); }
        }).start();
    }
    /** يعرض أي استثناء على الشاشة بدل ابتلاعه (يُقرأ في الاختبار الآلي). */
    private void safe(Runnable r) { try { r.run(); } catch (Throwable t) { android.util.Log.e("LABN", "screen failed", t); java.io.StringWriter w = new java.io.StringWriter(); t.printStackTrace(new java.io.PrintWriter(w)); TextView e = new TextView(this); e.setText("ERR " + w.toString().substring(0, Math.min(900, w.toString().length()))); e.setTextSize(11); e.setTextColor(Ds.BAD); setScreen(e, 9); } }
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
        TextView go = Ds.button(this, embedded && doneToday ? "الْعَوْدَةُ إِلَى ثَبَات" : doneToday ? "قِطْعَةٌ إِضَافِيَّة" : "ابْدَأ", Ds.Kind.PRIMARY, v -> { if (embedded && doneToday) finish(); else read(nextItem()); }); go.setTextSize(24); go.setMinHeight(dp(72)); col.addView(go, new LinearLayout.LayoutParams(-1, -2));
        TextView pk = Ds.button(this, "اخْتَرْ قِطْعَةً أُخْرَى", Ds.Kind.SECONDARY, v -> showPicker()); LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(-1, -2); pp.setMargins(0, dp(12), 0, dp(4)); if (!(embedded && doneToday)) col.addView(pk, pp);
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

    // ══ التدفق: قراءة 1 ← ملخّص ← قراءة 2 ← أسئلة ← نتيجة (وتحديد المستوى لأول مرة) ══
    private JSONObject cur; private final java.util.ArrayList<int[]> runW = new java.util.ArrayList<>(); private final java.util.ArrayList<Integer> runSecs = new java.util.ArrayList<>();
    private int qOk = 0, qN = 0; private boolean placing = false; private int placeRound = 0, placeLvl = 1; private final Set<String> used = new HashSet<>();

    private void read(JSONObject it) {
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) { pendingItem = it; requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 7); return; }
        cur = it; runW.clear(); runSecs.clear(); qOk = qN = 0; placing = false;
        if (!kid.optBoolean("placed") && it == nextItem()) { placing = true; placeRound = 0; placeLvl = kid.optInt("level", 1); used.clear(); doPlacement(); return; }
        startRead(1);
    }
    private JSONObject pendingItem;
    @Override public void onRequestPermissionsResult(int rc, String[] p, int[] r) { if (rc == 7) { if (r.length > 0 && r[0] == 0 && pendingItem != null) { JSONObject it = pendingItem; pendingItem = null; read(it); } else toast("لا يمكن السماع بلا إذن الميكروفون"); } }
    private void startRead(int n) {
        String label = placing ? "قِطْعَةٌ " + new String[]{"أُولَى", "ثَانِيَةٌ", "ثَالِثَةٌ"}[placeRound] + " مِنْ ثَلَاثٍ: اقْرَأْ بِصَوْتٍ عَالٍ" : (n == 1 ? "اقْرَأِ الْقِطْعَةَ بِصَوْتٍ عَالٍ" : "مَرَّةٌ أُخْرَى! حَاوِلْ أَنْ تَكُونَ أَسْرَعَ وَأَدَقّ");
        Intent i = new Intent(this, Main.class); i.putExtra("item_id", cur.optString("id")); i.putExtra("item_title", cur.optString("t")); i.putExtra("item_text", cur.optString("x")); i.putExtra("lang", en() ? "en-US" : "ar-SA"); i.putExtra("kid", kidId); i.putExtra("step", n - 1); i.putExtra("label", label);
        startActivityForResult(i, 100 + n);
    }
    @Override protected void onActivityResult(int rc, int res, Intent d) {
        if (rc < 101 || rc > 102) return;
        if (res != RESULT_OK || d == null) { showHome(); return; }
        int[] w = d.getIntArrayExtra("w"); int secs = d.getIntExtra("secs", 1); runW.add(w); runSecs.add(secs);
        if (placing) { afterPlacementRead(w, secs); return; }
        if (rc == 101) flash(); else if (cur.optJSONArray("q") != null && cur.optJSONArray("q").length() > 0) quiz(0); else finishSession();
    }
    // ── ملخّص انطلاقة الإحصائي (نفس engine.summarize) ──
    private int[] sum(int[] w, int secs) { int n = w.length, ok = 0, trouble = 0; for (int c : w) { int b = c & 3; if (b == 0) ok++; if (b != 0 || (c & 12) != 0) trouble++; } int acc = n > 0 ? Math.round(ok * 100f / n) : 0, tr = n > 0 ? Math.round(trouble * 100f / n) : 0; int wcpm = Math.round(ok / (Math.max(1, Math.max(secs, n * 0.3f)) / 60f)); return new int[]{acc, wcpm, tr}; }
    private java.util.List<String> trouble(int[] w, String[] words) { java.util.LinkedHashSet<String> out = new java.util.LinkedHashSet<>(); for (int i = 0; i < w.length && i < words.length; i++) if ((w[i] & 3) != 0 || (w[i] & 12) != 0) { String c = clean(words[i]); if (!c.isEmpty()) out.add(c); if (out.size() >= 8) break; } return new java.util.ArrayList<>(out); }
    private String clean(String w) { return en() ? w.replaceAll("[^A-Za-z']", "").toLowerCase() : w.replaceAll("[^\\u0621-\\u064A\\u064B-\\u0652\\u0670]", ""); }

    private LinearLayout page(int stepIdx, boolean withSteps) {
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        LinearLayout st = Ds.steps(this, 2); Ds.setSteps(st, stepIdx, true);
        col.addView(Ds.topBar(this, Ds.Icon.CLOSE, v -> new android.app.AlertDialog.Builder(this).setMessage("تُنْهِي التَّمْرِينَ الآنَ؟ لَنْ يُحْفَظَ شَيْءٌ.").setPositiveButton("نَعَم", (d, x) -> showHome()).setNegativeButton("لا", null).show(), withSteps ? st : null, null), new LinearLayout.LayoutParams(-1, -2));
        return col;
    }
    private LinearLayout stat(String num, String lbl) { LinearLayout c = Ds.card(this); c.setGravity(Gravity.CENTER_HORIZONTAL); TextView n = Ds.title(this, num); n.setTextSize(34); n.setTextColor(Ds.ACC); n.setGravity(Gravity.CENTER); c.addView(n); TextView l = Ds.label(this, lbl, true); l.setTextSize(Ds.T_SMALL); l.setGravity(Gravity.CENTER); c.addView(l); return c; }
    private LinearLayout statRow(LinearLayout... cs) { LinearLayout r = new LinearLayout(this); for (LinearLayout c : cs) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1f); p.setMargins(dp(5), 0, dp(5), 0); r.addView(c, p); } return r; }
    private void chipsOfWords(LinearLayout parent, java.util.List<String> ws, final TextView syl) {
        LinearLayout row = new LinearLayout(this); row.setGravity(Gravity.CENTER); row.setLayoutDirection(en() ? View.LAYOUT_DIRECTION_LTR : View.LAYOUT_DIRECTION_RTL);
        for (final String w : ws.subList(0, Math.min(5, ws.size()))) { TextView c = new TextView(this); c.setText(w); c.setTypeface(en() ? Ds.READEX_EN : Ds.NASKH_B); c.setTextSize(24); c.setTextColor(Ds.INK); c.setPadding(dp(16), dp(8), dp(16), dp(8)); c.setBackground(Ds.box(this, Ds.CARD, Ds.LINE, 999)); c.setOnClickListener(v -> { if (syl != null) syl.setText(syllables(w)); playWord(w); }); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2); p.setMargins(dp(4), dp(4), dp(4), dp(4)); row.addView(c, p); }
        parent.addView(row);
    }
    /** تقطيع المقاطع العربية المشكّلة (نفس syllabify في engine.js). */
    private String syllables(String word) {
        if (en()) return word;
        String w = word.replaceAll("[^\\u0621-\\u064A\\u064B-\\u0652\\u0670]", ""); java.util.ArrayList<String> cl = new java.util.ArrayList<>();
        for (char ch : w.toCharArray()) { boolean dia = (ch >= 0x064B && ch <= 0x0652) || ch == 0x0670; if (dia) { if (!cl.isEmpty()) cl.set(cl.size() - 1, cl.get(cl.size() - 1) + ch); } else cl.add(String.valueOf(ch)); }
        java.util.ArrayList<String> out = new java.util.ArrayList<>(); StringBuilder cu = new StringBuilder(); boolean curV = false;
        for (String c : cl) { boolean hv = c.matches(".*[\\u064B-\\u0650\\u0670].*"); if (hv) { if (curV) { out.add(cu.toString()); cu.setLength(0); cu.append(c); } else cu.append(c); curV = true; } else cu.append(c); }
        if (cu.length() > 0) out.add(cu.toString());
        return android.text.TextUtils.join(" · ", out);
    }
    private org.json.JSONObject wrdIdx; private android.media.MediaPlayer mp;
    private void playWord(final String w) {
        new Thread(() -> {
            try {
                if (wrdIdx == null) wrdIdx = new JSONObject(get(en() ? "/wrd_en/index.json?v=4" : "/wrd/index.json?v=4"));
                JSONObject e = wrdIdx.optJSONObject(w); String url = null;
                if (e != null && en()) { JSONArray n = e.optJSONArray("n"); if (n != null) url = BASE + "/wrd_en/" + n.optString(0) + ".mp3?v=4"; }
                else if (wrdIdx.optJSONArray(w) != null) url = BASE + "/wrd/" + wrdIdx.optJSONArray(w).optString(0) + ".mp3?v=4";
                if (url == null) return;
                final String u = url; runOnUiThread(() -> { try { if (mp != null) mp.release(); mp = new android.media.MediaPlayer(); mp.setDataSource(u); mp.setOnPreparedListener(m -> m.start()); mp.prepareAsync(); } catch (Exception ignored) {} });
            } catch (Exception ignored) {}
        }).start();
    }

    // ── ملخّص القراءة الأولى ──
    private void flash() {
        int[] w = runW.get(0), sm = sum(w, runSecs.get(0)); java.util.List<String> tw = trouble(w, cur.optString("x").split(" "));
        LinearLayout col = page(1, true); LinearLayout mid = new LinearLayout(this); mid.setOrientation(LinearLayout.VERTICAL); mid.setGravity(Gravity.CENTER);
        TextView h = Ds.label(this, "قِرَاءَتُكَ الْأُولَى", true); h.setTextSize(22); h.setGravity(Gravity.CENTER); mid.addView(h);
        LinearLayout sr = statRow(stat(ar(String.valueOf(sm[1])), "كَلِمَةٌ صَحِيحَةٌ فِي الدَّقِيقَة"), stat(ar(sm[0] + "٪"), "الدِّقَّة")); LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, -2); sp.setMargins(0, dp(20), 0, dp(20)); mid.addView(sr, sp);
        if (!tw.isEmpty()) { TextView t = Ds.label(this, "كَلِمَاتٌ نَنْتَبِهُ لَهَا فِي الْمَرَّةِ الْقَادِمَةِ", true); t.setGravity(Gravity.CENTER); mid.addView(t); chipsOfWords(mid, tw, null); }
        else { TextView t = Ds.label(this, "قِرَاءَةٌ نَظِيفَةٌ! حَاوِلْ أَنْ تَكُونَ أَسْرَعَ", true); t.setTextSize(21); t.setGravity(Gravity.CENTER); mid.addView(t); }
        col.addView(mid, new LinearLayout.LayoutParams(-1, 0, 1f));
        TextView go = Ds.button(this, "هَيَّا", Ds.Kind.PRIMARY, v -> startRead(2)); go.setTextSize(24); go.setMinHeight(dp(72)); col.addView(go, new LinearLayout.LayoutParams(-1, -2));
        setScreen(col, 3);
    }
    // ── الأسئلة ──
    private void quiz(final int qi) {
        JSONArray qs = cur.optJSONArray("q"); if (qi >= qs.length()) { finishSession(); return; }
        JSONArray q = qs.optJSONArray(qi); final String good = q.optString(1); java.util.ArrayList<String> opts = new java.util.ArrayList<>(); for (int i = 1; i < q.length(); i++) opts.add(q.optString(i)); java.util.Collections.shuffle(opts);
        LinearLayout col = page(1, true); LinearLayout card = Ds.card(this); card.setLayoutDirection(en() ? View.LAYOUT_DIRECTION_LTR : View.LAYOUT_DIRECTION_RTL);
        TextView qt = new TextView(this); qt.setText(q.optString(0)); qt.setTypeface(en() ? Ds.READEX_EN : Ds.NASKH_B); qt.setTextSize(28); qt.setTextColor(Ds.INK); qt.setLineSpacing(0, 1.4f); qt.setPadding(0, 0, 0, dp(14)); card.addView(qt);
        final boolean[] lock = {false}; final java.util.ArrayList<TextView> btns = new java.util.ArrayList<>();
        for (final String o : opts) {
            final TextView b = new TextView(this); b.setText(o); b.setTypeface(en() ? Ds.READEX_EN : Ds.NASKH_B); b.setTextSize(24); b.setTextColor(Ds.INK); b.setGravity(Gravity.CENTER); b.setPadding(dp(14), dp(16), dp(14), dp(16)); b.setBackground(Ds.box(this, Ds.BG, Ds.LINE, 18)); b.setClickable(true); btns.add(b);
            b.setOnClickListener(v -> {
                if (lock[0]) return; lock[0] = true; qN++; boolean ok = o.equals(good); if (ok) qOk++;
                b.setBackground(Ds.box(this, ok ? Color.parseColor("#DDF3E4") : Color.parseColor("#FFD5D1"), ok ? Ds.OK : Ds.BAD, 18));
                if (!ok) for (TextView x : btns) if (x.getText().toString().equals(good)) x.setBackground(Ds.box(this, Color.parseColor("#DDF3E4"), Ds.OK, 18));
                host.postDelayed(() -> quiz(qi + 1), ok ? 900 : 1700);
            });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.setMargins(0, 0, 0, dp(10)); card.addView(b, p);
        }
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, -2); cp.setMargins(0, dp(20), 0, 0); col.addView(card, cp);
        setScreen(col, 3);
    }
    // ── حفظ النتيجة ثم شاشة النتيجة ──
    private JSONObject runJson(int[] w, int secs) throws Exception { JSONObject r = new JSONObject(); r.put("mode", "live"); r.put("secs", secs); r.put("w", new JSONArray(toList(w))); r.put("g", new JSONArray(toList(new int[w.length]))); r.put("subs", new JSONArray()); r.put("helps", 0); return r; }
    private java.util.List<Integer> toList(int[] a) { java.util.ArrayList<Integer> l = new java.util.ArrayList<>(); for (int x : a) l.add(x); return l; }
    private static String post(String path, String body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + path).openConnection(); c.setRequestMethod("POST"); c.setDoOutput(true); c.setRequestProperty("content-type", "application/json"); c.setConnectTimeout(8000); c.setReadTimeout(15000);
        c.getOutputStream().write(body.getBytes("UTF-8")); try (InputStream in = c.getInputStream()) { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] bb = new byte[4096]; int n; while ((n = in.read(bb)) > 0) o.write(bb, 0, n); return o.toString("UTF-8"); }
    }
    private void finishSession() {
        TextView wait = Ds.label(this, "…", true); wait.setGravity(Gravity.CENTER); setScreen(wait, 4);
        new Thread(() -> {
            JSONObject res = null;
            try {
                JSONObject b = new JSONObject(); b.put("pid", cur.optString("id")); b.put("kind", "normal"); b.put("warm", new JSONObject().put("ok", 0).put("n", 0));
                JSONArray runs = new JSONArray(); for (int i = 0; i < runW.size(); i++) runs.put(runJson(runW.get(i), runSecs.get(i))); b.put("runs", runs); b.put("q", new JSONObject().put("ok", qOk).put("n", qN));
                res = new JSONObject(post("/api/kid/" + kidId + "/session", b.toString())); kid = new JSONObject(get("/api/kid/" + kidId));
            } catch (Exception e) { res = null; }
            final JSONObject fr = res; runOnUiThread(() -> showResult(fr));
        }).start();
    }
    /** فرحة الإنجاز: قصاصات ملوّنة تتساقط ونغمتان قصيرتان. */
    private void celebrate() {
        try {
            final FrameLayout ov = new FrameLayout(this); host.addView(ov, new FrameLayout.LayoutParams(-1, -1)); ov.setClickable(false);
            int[] cols = {0xFFE8791B, 0xFF1F9C98, 0xFF2E9E5B, 0xFFF5B301, 0xFFD6453D, 0xFF7B5EA7}; java.util.Random r = new java.util.Random();
            int W = Math.max(host.getWidth(), getResources().getDisplayMetrics().widthPixels), H = Math.max(host.getHeight(), getResources().getDisplayMetrics().heightPixels);
            for (int i = 0; i < 48; i++) {
                View v = new View(this); v.setBackgroundColor(cols[r.nextInt(cols.length)]); int sz = dp(7 + r.nextInt(8));
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(sz, (int) (sz * 1.7f)); lp.leftMargin = r.nextInt(W); lp.topMargin = -dp(30); ov.addView(v, lp);
                v.setRotation(r.nextInt(360)); v.animate().translationY(H + dp(60)).translationX((r.nextFloat() - 0.5f) * dp(140)).rotationBy(r.nextBoolean() ? 400 : -400).setStartDelay(r.nextInt(700)).setDuration(1900 + r.nextInt(1500)).start();
            }
            host.postDelayed(() -> { try { host.removeView(ov); } catch (Exception ignored) {} }, 4600);
            final android.media.ToneGenerator tg = new android.media.ToneGenerator(android.media.AudioManager.STREAM_MUSIC, 70);
            tg.startTone(android.media.ToneGenerator.TONE_PROP_ACK, 260); host.postDelayed(() -> { tg.startTone(android.media.ToneGenerator.TONE_PROP_BEEP2, 380); }, 420); host.postDelayed(tg::release, 1500);
        } catch (Exception ignored) {}
    }
    private void showResult(JSONObject res) {
        int[] last = runW.get(runW.size() - 1); int[] sm = sum(last, runSecs.get(runSecs.size() - 1)); boolean up = runW.size() > 1 && sum(runW.get(1), runSecs.get(1))[1] > sum(runW.get(0), runSecs.get(0))[1];
        String msg = "a".equals(kid.optString("track")) ? (up ? "أَسْرَعُ مِنَ الْمَرَّةِ الْأُولَى! أَنْتَ بَطَل" : "أَحْسَنْتَ! كُلُّ يَوْمٍ تَصِيرُ أَقْوَى") : (up ? "تَحَسُّنٌ وَاضِحٌ فِي الْمَرَّةِ الثَّانِيَة" : "عَمَلٌ مُنْتَظِمٌ، وَالنَّتَائِجُ سَتَظْهَرُ");
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER_HORIZONTAL); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); col.setGravity(Gravity.CENTER); col.setPadding(0, dp(8), 0, dp(8)); final LinearLayout sv = col;
        ImageView starV = Ds.icon(this, Ds.Icon.STAR, 68, Color.parseColor("#F5B301")); col.addView(starV, new LinearLayout.LayoutParams(dp(68), dp(68))); starV.setScaleX(0f); starV.setScaleY(0f); starV.animate().scaleX(1f).scaleY(1f).setDuration(700).setInterpolator(new android.view.animation.OvershootInterpolator(3f)).start();
        TextView h = Ds.title(this, msg); h.setTextSize(26); h.setGravity(Gravity.CENTER); h.setPadding(dp(8), dp(8), dp(8), dp(10)); col.addView(h);
        LinearLayout[] st = qN > 0 ? new LinearLayout[]{stat(ar(String.valueOf(sm[1])), "كَلِمَةٌ صَحِيحَةٌ فِي الدَّقِيقَة"), stat(ar(sm[0] + "٪"), "الدِّقَّة"), stat(ar(qOk + "/" + qN), "الْفَهْم")} : new LinearLayout[]{stat(ar(String.valueOf(sm[1])), "كَلِمَةٌ صَحِيحَةٌ فِي الدَّقِيقَة"), stat(ar(sm[0] + "٪"), "الدِّقَّة")};
        col.addView(statRow(st), new LinearLayout.LayoutParams(-1, -2));
        if (runW.size() > 1) { TextView t = Ds.label(this, "الْمَرَّةُ الْأُولَى " + ar(String.valueOf(sum(runW.get(0), runSecs.get(0))[1])) + " ← الثَّانِيَةُ " + ar(String.valueOf(sm[1])), true); t.setTextSize(17); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(10), 0, 0); col.addView(t); }
        JSONObject lc = res == null ? null : res.optJSONObject("levelChange");
        if (lc != null) { int to = lc.optInt("to"), fr = lc.optInt("from"); TextView t = Ds.label(this, to > fr ? "ارْتَقَيْتَ إِلَى الْمُسْتَوَى " + ar(String.valueOf(to)) : "سَنَعُودُ إِلَى الْمُسْتَوَى " + ar(String.valueOf(to)) + " لِنُثَبِّتَ الْقِرَاءَةَ", false); t.setTextColor(Ds.ACC); t.setTextSize(20); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(14), 0, 0); col.addView(t); }
        java.util.List<String> tw = trouble(last, cur.optString("x").split(" ")); if (tw.size() > 3) tw = new java.util.ArrayList<>(tw.subList(0, 3));
        if (!tw.isEmpty()) { TextView t = Ds.label(this, "كَلِمَاتٌ تَدَرَّبْ عَلَيْهَا · اضْغَطْ لِتَسْمَعَ", true); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(12), 0, dp(4)); col.addView(t); final TextView sy = new TextView(this); sy.setTypeface(en() ? Ds.READEX_EN : Ds.NASKH_B); sy.setTextSize(28); sy.setTextColor(Ds.ACC); sy.setGravity(Gravity.CENTER); sy.setMinHeight(dp(44)); col.addView(sy); chipsOfWords(col, tw, sy); }
        if (res == null) { TextView t = Ds.label(this, "لَمْ يُحْفَظِ التَّمْرِينُ (لَا يُوجَدُ اتِّصَال)", false); t.setTextColor(Ds.BAD); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(14), 0, 0); col.addView(t); }
        LinearLayout outer = new LinearLayout(this); outer.setOrientation(LinearLayout.VERTICAL); outer.addView(sv, new LinearLayout.LayoutParams(-1, 0, 1f)); sv.setClipChildren(false);
        TextView hb = Ds.button(this, embedded ? "الْعَوْدَةُ إِلَى ثَبَات" : "الرَّئِيسِيَّة", Ds.Kind.PRIMARY, v -> { if (embedded) finish(); else showHome(); }); hb.setTextSize(24); hb.setMinHeight(dp(72)); outer.addView(hb, new LinearLayout.LayoutParams(-1, -2));
        setScreen(outer, 4); if (res != null) celebrate();
    }

    // ── تحديد المستوى (أول مرة): ثلاث قراءات تتكيّف ──
    private void doPlacement() {
        JSONArray all = items(); JSONObject pick = null; int bestN = 1 << 30, bestD = 1 << 30;
        for (int i = 0; i < all.length(); i++) { JSONObject o = all.optJSONObject(i); if (used.contains(o.optString("id")) || doneSet().contains(o.optString("id"))) continue; int d = Math.abs(o.optInt("l") - placeLvl), n = o.optInt("n"); if (d < bestD || (d == bestD && n < bestN)) { bestD = d; bestN = n; pick = o; } }
        if (pick == null) { placing = false; showHome(); return; }
        used.add(pick.optString("id")); cur = pick; runW.clear(); runSecs.clear(); startRead(1);
    }
    private void afterPlacementRead(final int[] w, final int secs) {
        final int[] sm = sum(w, secs); final JSONObject it = cur;
        new Thread(() -> { try { JSONObject b = new JSONObject(); b.put("pid", it.optString("id")); b.put("kind", "placement"); b.put("runs", new JSONArray().put(runJson(w, secs))); post("/api/kid/" + kidId + "/session", b.toString()); } catch (Exception ignored) {} }).start();
        placeLvl = (sm[0] >= 88 && sm[2] <= 18) ? Math.min(6, placeLvl + 1) : Math.max(1, placeLvl - 1); placeRound++;
        if (placeRound < 3) {
            LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
            TextView h = Ds.title(this, (placeRound == 1 ? "جَمِيل" : "أَحْسَنْتَ") + "!"); h.setTextSize(36); h.setGravity(Gravity.CENTER); col.addView(h); TextView s = Ds.label(this, "قِطْعَةٌ أُخْرَى", true); s.setTextSize(22); s.setGravity(Gravity.CENTER); s.setPadding(0, dp(8), 0, dp(24)); col.addView(s);
            TextView go = Ds.button(this, "هَيَّا", Ds.Kind.PRIMARY, v -> doPlacement()); go.setTextSize(24); col.addView(go, new LinearLayout.LayoutParams(-1, -2)); setScreen(col, 3);
        } else {
            TextView wait = Ds.label(this, "…", true); wait.setGravity(Gravity.CENTER); setScreen(wait, 4);
            new Thread(() -> { try { post("/api/kid/" + kidId + "/placement", "{}"); kid = new JSONObject(get("/api/kid/" + kidId)); } catch (Exception ignored) {} runOnUiThread(() -> {
                placing = false; LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER); col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
                col.addView(Ds.icon(this, Ds.Icon.STAR, 84, Color.parseColor("#F5B301")), new LinearLayout.LayoutParams(dp(84), dp(84)));
                TextView h = Ds.title(this, "مُسْتَوَاكَ: " + ar(String.valueOf(kid.optInt("level", 1)))); h.setTextSize(36); h.setGravity(Gravity.CENTER); h.setPadding(0, dp(12), 0, dp(8)); col.addView(h);
                TextView s = Ds.label(this, "سَنَبْدَأُ مِنْ هُنَا، وَيَرْتَفِعُ تِلْقَائِيًّا حِينَ تَتَقَدَّمُ", true); s.setTextSize(20); s.setGravity(Gravity.CENTER); s.setPadding(0, 0, 0, dp(24)); col.addView(s);
                TextView go = Ds.button(this, "هَيَّا نَبْدَأ", Ds.Kind.PRIMARY, v -> showHome()); go.setTextSize(24); col.addView(go, new LinearLayout.LayoutParams(-1, -2)); setScreen(col, 4); }); }).start();
        }
    }
}
