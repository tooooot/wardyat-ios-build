package net.wardyat.labn;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.View;
import android.widget.*;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/** التلاوة الأصلية: صفحة المصحف وحدها، تسمع القارئ بجلسة متصلة وتتتبّعه بغسل ذهبي، وتُسمعه الشيخ عند لمس كلمة. بلا نص مسموع ولا نقاط. */
public class Tilawa extends Activity implements LiveEngine.Cb {
    private static final String TBASE = "https://thabat.wardyat.net";
    private final Handler h = new Handler(Looper.getMainLooper());
    private MushafView mv; private LiveEngine eng; private JSONObject words, plan, waqf; private JSONArray chapters;
    private TextView dbg; private String lastHeard = ""; private int dbgG, dbgY;
    private final Runnable dbgTick = new Runnable() { public void run() { dbgDraw(); if (dbg != null && dbg.getVisibility() == View.VISIBLE) h.postDelayed(this, 500); } };
    private void dbgDraw() { if (dbg == null) return; String ht = lastHeard.length() > 90 ? "…" + lastHeard.substring(lastHeard.length() - 90) : lastHeard; dbg.setText("وضع الاختبار\nسمعتُ: " + (ht.isEmpty() ? "— لا شيء بعد —" : ht) + "\nالمؤشر " + cur + "/" + R.length + " · أخضر " + dbgG + " · مشكوك " + dbgY + "\n" + eng.stats() + (pOn ? "\nالشيخ يقرأ" : "")); }
    private LinearLayout strip; private TextView stripTx, recBtn; private long lastTextAt = 0; private int stripTop = 0;
    private final Runnable stripTick = new Runnable() { public void run() {
        double lv = eng.level; int bars = lv < 150 ? 0 : lv < 500 ? 1 : lv < 1500 ? 2 : lv < 4000 ? 3 : 4; StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 4; i++) sb.append(i < bars ? '▮' : '▯');
        boolean micOk = listening && System.currentTimeMillis() - eng.lastMicAt < 1500;
        String ht = lastHeard.length() > 46 ? "…" + lastHeard.substring(lastHeard.length() - 46) : lastHeard;
        long age = lastTextAt == 0 ? -1 : (System.currentTimeMillis() - lastTextAt) / 1000;
        stripTx.setText((micOk ? "🎙 " : "⏸ ") + sb + (pOn ? " الشيخ يقرأ" : "") + (ht.isEmpty() ? "  — لم أسمع بعد —" : "  " + ht) + (age > 4 ? "  (قبل " + age + "ث)" : ""));
        if (!done && R.length > 0 && hiIdx() != lastHi) { lastHi = hiIdx(); mv.setCur(lastHi, false); }
        if (eng.isRec()) recBtn.setText("■"); else recBtn.setText("●");
        h.postDelayed(this, 300); } };
    private void toggleRec() {
        if (eng.isRec()) { final java.io.File f = eng.stopRec(); recBtn.setTextColor(Color.parseColor("#ff8a80")); if (f == null) return; Toast.makeText(this, "جارٍ رفع التسجيل…", Toast.LENGTH_SHORT).show(); Telem.uploadRec(f, page, "", ok -> Toast.makeText(this, ok ? "رُفع التسجيل ✓" : "تعذّر رفع التسجيل", Toast.LENGTH_LONG).show()); return; }
        if (!listening) startListen();
        java.io.File f = new java.io.File(getCacheDir(), "rec_" + System.currentTimeMillis() + ".wav");
        if (eng.startRec(f)) { recBtn.setTextColor(Color.RED); Toast.makeText(this, "يسجّل… اقرأ، ثم اضغط ■ للإيقاف والرفع", Toast.LENGTH_SHORT).show(); } else Toast.makeText(this, "تعذّر بدء التسجيل", Toast.LENGTH_SHORT).show();
    }
    /** المؤشر المعروض: التفريغ يتأخر عن القارئ بكلمة تقريباً (قياس المحاكي: وسيط كلمة واحدة)، فنقدّم التظليل كلمة واحدة ما دام يتكلم الآن، وعند سكوته نعرض الموضع الدقيق. */
    private int hiIdx() { if (R.length == 0) return 0; int lead = (iso & 4) != 0 ? 0 : (listening && System.currentTimeMillis() - eng.lastLoudAt < 1500) ? 1 : 0; return Math.min(R.length - 1, cur + lead); }
    private int lastHi = -1;
    private boolean endTimer = false; private int iso = 0; private int tbNext = 0; private String tbKid, tbSess, tbOrigin;
    private int prevCur = 0;
    private int page = 604; private final List<MushafView.W> E = new ArrayList<>(); private String[] R = new String[0]; private int[] st = new int[0];
    private final Track.Flow flow = new Track.Flow(); private boolean done = false, listening = false, frameOn = false; private int cur = 0;
    private LinearLayout topBar, botBar; private TextView say; private android.media.MediaPlayer mp; private FrameLayout root; private int tokP = 0;
    private int dp(float v) { return Ds.dp(this, v); }
    private String asset(String n) throws Exception { InputStream in = getAssets().open(n); byte[] b = new byte[in.available()]; in.read(b); in.close(); return new String(b, "UTF-8"); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Ds.init(this);
        page = getIntent().getIntExtra("page", 604);
        tbKid = getIntent().getStringExtra("kid"); tbSess = getIntent().getStringExtra("sess"); tbOrigin = getIntent().getStringExtra("origin"); setResult(RESULT_OK); iso = getIntent().getIntExtra("iso", 0); LiveEngine.testFlags = iso; Telem.off = (iso & 2) != 0; Telem.init(this, tbOrigin, "tilawa"); Telem.step("open", "p" + page);
        try { words = new JSONObject(asset("qd/words.json")); plan = new JSONObject(asset("qd/plan_ab2.json")); chapters = new JSONArray(asset("qd/chapters.json")); try { waqf = new JSONObject(asset("waqf.json")); } catch (Exception e) { waqf = new JSONObject(); } } catch (Exception e) { Toast.makeText(this, "بيانات المصحف غير موجودة", Toast.LENGTH_LONG).show(); finish(); return; }
        root = new FrameLayout(this); root.setBackgroundColor(Color.parseColor("#efe6cc"));
        mv = new MushafView(this); mv.setTap(this::onTapWord); root.addView(mv, new FrameLayout.LayoutParams(-1, -1));
        // القائمة تظهر بلمسة على النقاط وتختفي وحدها (كما في ثبات)
        TextView dots = new TextView(this); dots.setText("⋯"); dots.setTextSize(22); dots.setTextColor(Color.parseColor("#14503a")); dots.setGravity(Gravity.CENTER); dots.setAlpha(0.55f); dots.setOnClickListener(v -> menu(true)); dots.setOnLongClickListener(v -> { if (dbg == null) return true; boolean on = dbg.getVisibility() != View.VISIBLE; dbg.setVisibility(on ? View.VISIBLE : View.GONE); Telem.step("testmode", on ? "on" : "off"); if (on) h.post(dbgTick); return true; });
        FrameLayout.LayoutParams dp0 = new FrameLayout.LayoutParams(dp(40), dp(40), Gravity.TOP | Gravity.LEFT); root.addView(dots, dp0);
        dbg = new TextView(this); dbg.setTextSize(12); dbg.setTextColor(Color.WHITE); dbg.setBackgroundColor(Color.parseColor("#cc10241c")); dbg.setPadding(dp(10), dp(6), dp(10), dp(6)); dbg.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); dbg.setVisibility(View.GONE); dbg.setClickable(false);
        FrameLayout.LayoutParams dbp = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM); dbp.bottomMargin = dp(96); root.addView(dbg, dbp);
        strip = new LinearLayout(this); strip.setOrientation(LinearLayout.HORIZONTAL); strip.setGravity(Gravity.CENTER_VERTICAL); strip.setBackgroundColor(Color.parseColor("#e610241c")); strip.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); strip.setPadding(dp(8), 0, dp(8), 0);
        stripTx = new TextView(this); stripTx.setTextSize(12); stripTx.setTextColor(Color.WHITE); stripTx.setSingleLine(true); stripTx.setEllipsize(android.text.TextUtils.TruncateAt.START); stripTx.setText("🎙 …");
        recBtn = new TextView(this); recBtn.setText("●"); recBtn.setTextSize(18); recBtn.setTextColor(Color.parseColor("#ff8a80")); recBtn.setGravity(Gravity.CENTER); recBtn.setOnClickListener(v -> toggleRec());
        strip.addView(recBtn, new LinearLayout.LayoutParams(dp(36), dp(28))); strip.addView(stripTx, new LinearLayout.LayoutParams(0, -2, 1f));
        root.addView(strip, new FrameLayout.LayoutParams(-1, dp(28), Gravity.BOTTOM));
        topBar = new LinearLayout(this); topBar.setOrientation(LinearLayout.HORIZONTAL); topBar.setGravity(Gravity.CENTER_VERTICAL); topBar.setBackgroundColor(Color.parseColor("#f7f0dc")); topBar.setElevation(dp(8)); topBar.setPadding(dp(10), dp(8), dp(10), dp(8)); topBar.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); topBar.setVisibility(View.GONE);
        topBar.addView(Ds.iconButton(this, Ds.Icon.CLOSE, v -> finish()), new LinearLayout.LayoutParams(dp(46), dp(46)));
        TextView nx = Ds.chip(this, "›", false, v -> goPage(page - 1)); topBar.addView(nx);
        TextView sel = Ds.chip(this, "السورة", false, v -> pickSurah()); LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(0, -2, 1f); sp.setMargins(dp(8), 0, dp(8), 0); topBar.addView(sel, sp); sel.setTag("sel");
        TextView pv = Ds.chip(this, "‹", false, v -> goPage(page + 1)); topBar.addView(pv);
        root.addView(topBar, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
        botBar = new LinearLayout(this); botBar.setOrientation(LinearLayout.HORIZONTAL); botBar.setGravity(Gravity.CENTER_VERTICAL); botBar.setBackgroundColor(Color.parseColor("#f7f0dc")); botBar.setElevation(dp(8)); botBar.setPadding(dp(14), dp(8), dp(14), dp(8)); botBar.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); botBar.setVisibility(View.GONE);
        FrameLayout micB = Ds.iconButton(this, Ds.Icon.MIC, v -> { if (listening) stopListen(); else startListen(); }); botBar.addView(micB, new LinearLayout.LayoutParams(dp(50), dp(50)));
        say = Ds.label(this, "", true); say.setPadding(dp(12), 0, dp(12), 0); botBar.addView(say, new LinearLayout.LayoutParams(0, -2, 1f));
        root.addView(botBar, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
        setContentView(root);
        root.setOnApplyWindowInsetsListener((v, ins) -> { mv.setPadding(0, 0, 0, 0); FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) mv.getLayoutParams(); lp.setMargins(dp(4), ins.getSystemWindowInsetTop() + dp(2), dp(4), ins.getSystemWindowInsetBottom() + dp(32)); mv.setLayoutParams(lp); ((FrameLayout.LayoutParams) topBar.getLayoutParams()).topMargin = ins.getSystemWindowInsetTop(); ((FrameLayout.LayoutParams) strip.getLayoutParams()).bottomMargin = ins.getSystemWindowInsetBottom() + dp(2); ((FrameLayout.LayoutParams) botBar.getLayoutParams()).bottomMargin = ins.getSystemWindowInsetBottom(); return ins; });
        root.requestApplyInsets(); if ((iso & 1) == 0) h.post(stripTick);
        eng = new LiveEngine(this, this); eng.setBarge(false, () -> { if (pOn) { android.util.Log.d("LABN", "barge-in"); Telem.step("barge", "p" + page); stopSheikh(); } });
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 3);
        loadPage(page); h.postDelayed(() -> { if (!done) startListen(); }, 900);
    }
    @Override public void onRequestPermissionsResult(int rc, String[] p, int[] r) { if (rc == 3 && r.length > 0 && r[0] == 0 && !listening) startListen(); }

    private void menu(boolean on) { topBar.setVisibility(on ? View.VISIBLE : View.GONE); botBar.setVisibility(on ? View.VISIBLE : View.GONE); h.removeCallbacks(hideMenu); if (on) h.postDelayed(hideMenu, 7000); }
    private final Runnable hideMenu = () -> menu(false);
    private void pickSurah() {
        final String[] names = new String[chapters.length()]; for (int i = 0; i < names.length; i++) { JSONObject c = chapters.optJSONObject(i); names[i] = c.optInt("n") + ". " + c.optString("name"); }
        new android.app.AlertDialog.Builder(this).setItems(names, (d, i) -> goPage(chapters.optJSONObject(i).optInt("page"))).show();
    }
    private void goPage(int p) { menu(false); p = Math.max(1, Math.min(604, p)); if (p == page && !done) return; if (tbKid != null) tbCall("read-page", "{\"page\":" + p + "}", null); stopListen(); page = p; done = false; loadPage(p); h.postDelayed(() -> { if (!done) startListen(); }, 400); }

    /** نحمّل الصفحة: بياناتها وخطها، ونبني قائمة الكلمات المتتبَّعة (بلا علامات نهاية الآية). */
    private void loadPage(int p) {
        try {
            JSONObject data = new JSONObject(asset("qp/p" + p + ".json")); Typeface tf = Typeface.createFromAsset(getAssets(), "qf/p" + p + ".ttf");
            String surah = ""; for (int i = 0; i < chapters.length(); i++) { JSONObject c = chapters.optJSONObject(i); if (c.optInt("page") <= p) surah = c.optString("name"); }
            int juz = p == 1 ? 1 : Math.min(30, (p - 2) / 20 + 1);
            mv.setPage(data, tf, surah, String.valueOf(juz), p, null);
            E.clear(); List<String> rr = new ArrayList<>();
            for (MushafView.Ln l : mv.lines()) {
                int a = -1, b = -1;
                if (l.kind.equals("line")) for (MushafView.W w : l.ws) {
                    if (w.marker) continue; JSONArray arr = words.optJSONArray(w.key); String t = arr == null || w.idx - 1 >= arr.length() ? null : arr.optString(w.idx - 1);
                    if (t == null || t.equals("_")) continue; String[] nn = Main.norm(t); if (nn.length == 0) continue;
                    w.e = E.size(); E.add(w); rr.add(nn[0]); if (a < 0) a = w.e; b = w.e;
                }
                mv.indexLine(l.row, a, b);
            }
            // السطر الأخير من السورة يُركَّز
            for (MushafView.Ln l : mv.lines()) if (l.kind.equals("line") && !l.ws.isEmpty() && l.ws.get(l.ws.size() - 1).marker) { String[] kv = l.ws.get(l.ws.size() - 1).key.split(":"); JSONObject ch = chapters.optJSONObject(Integer.parseInt(kv[0]) - 1); if (ch != null && ch.optInt("v") == Integer.parseInt(kv[1])) mv.markCenter(l.row, true); }
            R = rr.toArray(new String[0]); st = new int[R.length]; cur = 0; mv.setState(st); flow.reset(); mv.setPointer(0);
            for (int i = 0; i < topBar.getChildCount(); i++) { View v = topBar.getChildAt(i); if ("sel".equals(v.getTag())) ((TextView) v).setText(surah); }
            android.util.Log.d("LABN", "tilawa page=" + p + " words=" + R.length);
        } catch (Exception e) { android.util.Log.e("LABN", "tilawa load", e); Toast.makeText(this, "تعذّر تحميل الصفحة " + p, Toast.LENGTH_LONG).show(); }
    }

    // ── الاستماع ──
    private void startListen() { if (listening || R.length == 0) return; listening = true; mv.setLive(true); startFrames(); eng.start("ar-SA"); Telem.step("listen", "p" + page); say.setText("اقرأ، أنا أسمعك"); }
    private void stopListen() { if (listening) Telem.step("stop", "p" + page + " c" + cur + "/" + R.length); listening = false; mv.setLive(false); eng.stop(); }
    @Override public void onText(String t, int fc) {
        if (done) return;
        String[] hh = Main.norm(t); Track.Res r = Track.align(R, hh, fc); st = r.st; cur = r.cur; for (int i = 0; i < st.length; i++) if (st[i] == 3) st[i] = 2;   // القرآن: لا حمرة تلقائية، الشك فقط (الأحمر ينتظر قرار المالك)
        mv.setCur(hiIdx(), cur > prevCur + 1 || cur < prevCur); lastHi = hiIdx(); prevCur = cur;
        mv.setState(st);
        int g = 0, y = 0, rd = 0; for (int v : st) { if (v == 1) g++; else if (v == 2) y++; else if (v == 3) rd++; }
        android.util.Log.d("LABN", "tilawa cur=" + cur + "/" + R.length + " G" + g + "Y" + y + "R" + rd);
        lastHeard = t; lastTextAt = System.currentTimeMillis(); dbgG = g; dbgY = y; if (dbg != null && dbg.getVisibility() == View.VISIBLE) dbgDraw();
        int resolved = g + y + rd;
        if (R.length > 0 && resolved >= Math.ceil(R.length * 0.5) && (st[R.length - 1] == 1 || cur >= R.length - 1)) finishPage();   // وصل المؤشر آخر كلمة ونصف الصفحة محسوم (القراءة السريعة تقفز)
        else if (R.length > 0 && cur >= R.length - 1 && !endTimer) { endTimer = true; final int pg = page; h.postDelayed(() -> { endTimer = false; if (!done && pg == page && cur >= R.length - 1) { int rs = 0; for (int v : st) if (v != 0) rs++; if (rs >= Math.ceil(R.length * 0.3)) finishPage(); } }, 4000); }
    }
    private void finishPage() {
        if (done) return; done = true; stopListen(); say.setText("ما شاء الله، أتممت الصفحة ✓"); android.util.Log.d("LABN", "tilawa done page=" + page); Telem.ev("n_page", "done p" + page); Telem.flush(); Toast.makeText(this, "ما شاء الله، أتممتَ الصفحة ✓", Toast.LENGTH_SHORT).show();
        if (tbKid != null) tbCall("read", "{\"page\":" + page + "}", r -> { JSONObject rd = r.optJSONObject("reading"); if (rd != null) { if (rd.optBoolean("complete")) Toast.makeText(this, "🎉 أتممتَ إنجازك اليومي، وتابع إن شئت", Toast.LENGTH_LONG).show(); say.setText(rd.optBoolean("complete") ? "ما شاء الله، أتممت تلاوة اليوم ✓" : "أتممت " + rd.optInt("done") + " من " + rd.optInt("target") + " صفحات اليوم ✓"); int np = r.optInt("readPage", page + 1); tbNext = np >= 1 && np <= 604 ? np : page + 1; } });
        h.postDelayed(() -> { int np = tbNext > 0 ? tbNext : (page < 604 ? page + 1 : 0); tbNext = 0; if (np > 0) goPage(np); }, tbKid != null ? 2600 : 1500);   // انتقال تلقائي دائماً، والخروج بزر ✕
    }
    /** ثبات: نسجّل الصفحة المُتمّة ونعرض تقدّم اليوم (نفس واجهة v2 التي كانت تستخدمها صفحة الويب). */
    private void tbCall(final String path, final String json, final java.util.function.Consumer<JSONObject> ok) {
        if (tbKid == null || tbOrigin == null) return;
        new Thread(() -> {
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(tbOrigin + "/api/v2/kids/" + tbKid + "/" + path).openConnection();
                c.setRequestMethod("POST"); c.setDoOutput(true); c.setConnectTimeout(8000); c.setReadTimeout(12000); c.setRequestProperty("Content-Type", "application/json"); if (tbSess != null) c.setRequestProperty("X-Session", tbSess);
                c.getOutputStream().write(json.getBytes("UTF-8")); int code = c.getResponseCode();
                java.io.InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream(); java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] bb = new byte[4096]; int n; while ((n = in.read(bb)) > 0) o.write(bb, 0, n);
                final String body = o.toString("UTF-8"); android.util.Log.d("LABN", "tb " + path + " " + code + " " + body.length());
                final int cc = code; h.post(() -> { try { if (cc < 300 && ok != null) ok.accept(new JSONObject(body)); else if (cc >= 400 && cc != 409) Toast.makeText(this, "تعذّر الحفظ (" + cc + ")", Toast.LENGTH_LONG).show(); } catch (Exception ignored) {} });
            } catch (Exception e) { android.util.Log.d("LABN", "tb fail " + e); h.post(() -> Toast.makeText(this, "تعذّر الحفظ: لا اتصال", Toast.LENGTH_LONG).show()); }
        }).start();
    }
    @Override public void onLog(String s) { android.util.Log.d("LABN", s); if (s.startsWith("err ")) Telem.step("srerr", s); else if (s.startsWith("watchdog") || s.startsWith("stall")) Telem.ev("n_stall", "p" + page + " c" + cur + "/" + R.length + " " + s); }
    @Override public void onError(String why) { android.util.Log.d("LABN", "engine error " + why); Telem.ev("sr_fail", "p" + page + " " + why); Telem.flush(); say.setText("لا أستطيع السماع: " + why); }

    // ── الانسياب ──
    private void startFrames() { if (frameOn) return; frameOn = true; Choreographer.getInstance().postFrameCallback(frameCb); }
    private final Choreographer.FrameCallback frameCb = ns -> { frameNext(ns); };
    private void frameNext(long ns) { if (isFinishing()) { frameOn = false; return; } if (R.length > 0) mv.setPointer(flow.step(cur, ns / 1e9)); Choreographer.getInstance().postFrameCallback(frameCb); }

    // ── لمس كلمة: يسمعها من الشيخ؛ ضغطة طويلة: الآية كلها ──
    private String pKey; private int pA, pB; private boolean pOn = false;
    /** مقاطعة الشيخ: لمسة على المقطع الجاري تُسكته فوراً. */
    private void stopSheikh() { tokP++; try { if (mp != null) mp.release(); } catch (Exception ignored) {} mp = null; eng.mute(false); mv.setPlay(null, 0, 0); pOn = false; android.util.Log.d("LABN", "sheikh stop"); }
    private void onTapWord(MushafView.W w, boolean longPress) {
        if (pOn && w.key.equals(pKey) && w.idx >= pA && w.idx <= pB) { stopSheikh(); return; }
        try {
            String[] kv = w.key.split(":"); String ay = String.format(java.util.Locale.US, "%03d%03d", Integer.parseInt(kv[0]), Integer.parseInt(kv[1])); JSONObject o = plan.optJSONObject(ay); if (o == null) { android.widget.Toast.makeText(this, "لا صوت لهذه الآية " + ay, android.widget.Toast.LENGTH_SHORT).show(); return; }
            JSONArray fs = o.optJSONArray("fs"); if (fs == null || fs.length() == 0) { android.widget.Toast.makeText(this, "لا توقيت للآية " + ay, android.widget.Toast.LENGTH_SHORT).show(); return; } double s0, e0;
            int segA = 1, segB = fs.length(); // كلمات المقطع المشغَّل (1-based)
            if (!longPress) {
                JSONArray wq = waqf == null ? null : waqf.optJSONArray(w.key); int n = fs.length();
                if (wq != null && n > 0 && w.idx >= 1 && w.idx <= n) { for (int i = 0; i < wq.length(); i++) { int c = wq.getInt(i); if (c < w.idx) segA = c + 1; else { segB = c; break; } } }
                else { segA = 1; segB = n; }
            }
            if (segA < 1) segA = 1; if (segB > fs.length()) segB = fs.length();
            s0 = fs.getJSONArray(segA - 1).getDouble(1); e0 = fs.getJSONArray(segB - 1).getDouble(2);
            mv.setPlay(w.key, segA, segB); pKey = w.key; pA = segA; pB = segB; pOn = true;
            final int start = (int) (Math.max(0, s0 - 0.12) * 1000); final long dur = (long) ((e0 - s0 + 0.12) * 1000) + 350; final int my = ++tokP;
            eng.mute(true); if (mp != null) { try { mp.release(); } catch (Exception ignored) {} mp = null; }
            android.util.Log.d("LABN", "sheikh " + ay + (longPress ? " ayah" : " word " + w.idx));
            final String ayf = ay;
            new Thread(() -> {
                try {
                    java.io.File f = new java.io.File(getCacheDir(), "sh" + ayf + ".mp3");
                    if (!f.exists() || f.length() < 1000) {
                        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(TBASE + "/audio-ab2/" + ayf + ".mp3").openConnection();
                        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) Chrome/120"); c.setConnectTimeout(8000); c.setReadTimeout(8000);
                        if (c.getResponseCode() != 200) throw new Exception("http " + c.getResponseCode());
                        java.io.File t = new java.io.File(getCacheDir(), "sh" + ayf + ".tmp"); try (java.io.InputStream in = c.getInputStream(); java.io.FileOutputStream out = new java.io.FileOutputStream(t)) { byte[] bf = new byte[8192]; int n; while ((n = in.read(bf)) > 0) out.write(bf, 0, n); } t.renameTo(f);
                    }
                    h.post(() -> {
                        if (my != tokP || isFinishing()) return;
                        try {
                            if (mp != null) { try { mp.release(); } catch (Exception ignored) {} }
                            android.media.MediaPlayer m = new android.media.MediaPlayer(); mp = m;
                            m.setAudioAttributes(new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_MEDIA).setContentType(android.media.AudioAttributes.CONTENT_TYPE_MUSIC).build()); m.setVolume(1f, 1f);
                            m.setOnErrorListener((mm, what, ex) -> { android.util.Log.d("LABN", "sheikh error " + what + "/" + ex); android.widget.Toast.makeText(this, "تعذّر تشغيل صوت الشيخ (" + what + ")", android.widget.Toast.LENGTH_SHORT).show(); eng.mute(false); return true; });
                            m.setDataSource(f.getAbsolutePath());
                            final boolean[] started = {false};
                            m.setOnPreparedListener(mm -> { android.util.Log.d("LABN", "sheikh prepared dur=" + mm.getDuration());
                                final Runnable go = () -> { if (started[0] || my != tokP) return; started[0] = true; try { mm.start(); } catch (Exception ignored) {} android.util.Log.d("LABN", "sheikh start");
                                    h.postDelayed(() -> { if (my == tokP) { try { mm.release(); } catch (Exception ignored) {} if (mp == mm) mp = null; eng.mute(false); mv.setPlay(null, 0, 0); pOn = false; } }, dur + 300); };
                                mm.setOnSeekCompleteListener(x -> go.run()); mm.seekTo(start); h.postDelayed(go, 900); });
                            h.postDelayed(() -> { if (my == tokP && !started[0]) { android.widget.Toast.makeText(this, "الصوت لم يبدأ", android.widget.Toast.LENGTH_SHORT).show(); eng.mute(false); } }, 4000);
                            m.prepareAsync();
                        } catch (Exception e2) { android.util.Log.d("LABN", "sheikh exc2 " + e2); android.widget.Toast.makeText(this, "تعذّر تشغيل صوت الشيخ", android.widget.Toast.LENGTH_SHORT).show(); eng.mute(false); }
                    });
                } catch (Exception e3) { android.util.Log.d("LABN", "sheikh net " + e3); h.post(() -> { android.widget.Toast.makeText(this, "تعذّر تحميل صوت الشيخ", android.widget.Toast.LENGTH_SHORT).show(); eng.mute(false); }); }
            }).start();
            h.postDelayed(() -> { if (my == tokP) { try { if (mp != null) mp.release(); } catch (Exception ignored) {} mp = null; eng.mute(false); mv.setPlay(null, 0, 0); pOn = false; } }, 20000);
        } catch (Exception e) { android.util.Log.d("LABN", "sheikh exc " + e); android.widget.Toast.makeText(this, "تعذّر تشغيل صوت الشيخ", android.widget.Toast.LENGTH_SHORT).show(); eng.mute(false); }
    }
    @Override protected void onPause() { Telem.step("pause", "p" + page + " c" + cur + "/" + R.length); Telem.flush(); super.onPause(); }
    @Override protected void onDestroy() { h.removeCallbacks(stripTick); try { eng.stopRec(); } catch (Exception ignored) {} Telem.flush(); listening = false; try { eng.stop(); } catch (Exception ignored) {} if (mp != null) { try { mp.release(); } catch (Exception ignored) {} } super.onDestroy(); }
}
