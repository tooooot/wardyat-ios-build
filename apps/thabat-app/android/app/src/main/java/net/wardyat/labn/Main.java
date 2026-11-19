package net.wardyat.labn;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.content.ComponentName;
import android.content.pm.ResolveInfo;
import android.speech.RecognitionService;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.ParcelFileDescriptor;
import java.io.OutputStream;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Gravity;
import android.text.*;
import android.text.method.LinkMovementMethod;
import android.text.style.*;
import android.speech.tts.TextToSpeech;
import java.util.Locale;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.graphics.Typeface;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

/** تجربة أصلية خالصة: SpeechRecognizer في أندرويد بلا WebView. تقيس الانقطاع بين الجلسات بثلاثة أنماط. */
public class Main extends Activity {
    private TextView txt, stat, logv, now;
    private ScrollView sv;
    private SpeechRecognizer sr;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final List<ComponentName> svcs = new ArrayList<>();
    private final LinkedBlockingQueue<byte[]> q = new LinkedBlockingQueue<>();
    private volatile boolean micOn = false; private volatile int sid = 0; private AudioRecord ar; private long qDrop = 0;
    private final StringBuilder tl = new StringBuilder();
    private final java.io.ByteArrayOutputStream pcmAll = new java.io.ByteArrayOutputStream();
    private static final String[] PREF = {"دخلت المتجر مع أخي أردنا شراء حذاء رياضي وجدنا حذاء جميلا بسعر مناسب", "I went to the store with my brother we wanted to buy sports shoes we found nice shoes at a good price", "قل هو الله أحد الله الصمد لم يلد ولم يولد ولم يكن له كفوا أحد"};
    private static final String[] PDISP = {"دَخَلْتُ الْمَتْجَرَ مَعَ أَخِي أَرَدْنَا شِرَاءَ حِذَاءٍ رِيَاضِي وَجَدْنَا حِذَاءً جَمِيلاً بِسِعْرٍ مُنَاسِبٍ", "I went to the store with my brother. We wanted to buy sports shoes. We found nice shoes at a good price.".replace(".", ""), "قُلْ هُوَ اللَّهُ أَحَدٌ اللَّهُ الصَّمَدُ لَمْ يَلِدْ وَلَمْ يُولَدْ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ"};
    private static final String[] PLOC = {"ar-SA", "en-US", "ar-SA"}; private static final String[] PNAME = {"عربي", "English", "قرآن"};
    private FrameLayout frame; private boolean custom = false, finishing = false; private int stepIdx = 0; private LinearLayout btnRow; private int pi = 0; private String REF = PREF[0]; private String DISP = PDISP[0]; private String LOC = "ar-SA";
    private static final String REF_OLD = "دخلت المتجر مع أخي أردنا شراء حذاء رياضي وجدنا حذاء جميلا بسعر مناسب";
    private static final String DISP_OLD = "دَخَلْتُ الْمَتْجَرَ مَعَ أَخِي أَرَدْنَا شِرَاءَ حِذَاءٍ رِيَاضِي وَجَدْنَا حِذَاءً جَمِيلاً بِسِعْرٍ مُنَاسِبٍ";
    private int[] st = new int[0]; private boolean paused = false; private TextToSpeech tts; private TextView spell; private LinearLayout spellBox; private org.json.JSONObject SP, QJ; private android.media.MediaPlayer mp; private int spellTok = 0; private final java.util.Set<Integer> spelled = new java.util.HashSet<>(); private int spellFor = -1;
    private int mode = 0;            // 1 عادي، 2 مقطّع، 3 على الجهاز
    private boolean on = false;
    private final List<String> finals = new ArrayList<>();
    private String partial = "";
    private int sessions = 0, errors = 0, results = 0;
    private long t0, endAt = 0, deadTotal = 0, maxGap = 0, readyAt = 0;
    private final StringBuilder errCodes = new StringBuilder();
    private final StringBuilder log = new StringBuilder();

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Ds.init(this); NASKH = Ds.NASKH; NASKHB = Ds.NASKH_B;
        READEX = Ds.READEX; READEX_EN = Ds.READEX_EN;
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setBackgroundColor(BG);
        // الشريط العلوي: خروج + خطوات التقدّم (نفس شريط ثبات)
        LinearLayout stepsL = Ds.steps(this, 5); stepBars = new View[5]; for (int i = 0; i < 5; i++) stepBars[i] = stepsL.getChildAt(i); stepsRef = stepsL;
        credv = new TextView(this); credv.setTextSize(Ds.T_SMALL); credv.setTypeface(READEX); credv.setTextColor(INK); credv.setPadding(dp(14), dp(6), dp(14), dp(6)); credv.setBackground(Ds.box(this, CARD, LINE, 999)); credv.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.addView(Ds.topBar(this, Ds.Icon.CLOSE, v -> { if (custom) quitRead(); else stopAll(true); }, stepsL, credv));
        // اختيار القطعة (شرائح)
        LinearLayout r0 = new LinearLayout(this); r0.setOrientation(LinearLayout.HORIZONTAL); r0.setGravity(Gravity.CENTER); r0.setPadding(0, dp(12), 0, dp(10)); chips = new TextView[3];
        for (int q0 = 0; q0 < 3; q0++) { final int qq = q0; TextView c = Ds.chip(this, PNAME[q0], false, v -> pick(qq)); chips[q0] = c; LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT); cp.setMargins(dp(5), 0, dp(5), 0); r0.addView(c, cp); }
        { TextView g = Ds.chip(this, "التصميم", false, v -> startActivity(new android.content.Intent(this, Gallery.class))); LinearLayout.LayoutParams gp = new LinearLayout.LayoutParams(-2, -2); gp.setMargins(dp(5), 0, dp(5), 0); r0.addView(g, gp); }
        root.addView(r0);
        // بطاقة النص
        txt = new TextView(this); txt.setTextSize(30); txt.setTextColor(INK); txt.setTypeface(NASKH); txt.setLineSpacing(0, 1.3f); txt.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); txt.setGravity(Gravity.START); txt.setPadding(dp(22), dp(18), dp(22), dp(18));
        sv = new ScrollView(this); sv.setBackground(box(CARD, LINE, 24)); sv.addView(txt); sv.setVerticalScrollBarEnabled(false);
        root.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        // شريط الأخبار: سطر واحد يعطي إشارة «نسمعك»
        now = Ds.ticker(this); now.setText("…");
        LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(44)); np.setMargins(0, dp(12), 0, 0); root.addView(now, np);
        // تدخّل التهجئة (هادئ وقابل للتخطي)
        spellBox = new Sheet(this); spellBox.setOrientation(LinearLayout.VERTICAL); spellBox.setBackground(Ds.box(this, Ds.CARD, Ds.LINE, 28)); spellBox.setElevation(dp(14)); spellBox.setVisibility(View.GONE); spellBox.setPadding(dp(18), dp(14), dp(18), dp(14));
        spell = new TextView(this); spell.setTextSize(28); spell.setTypeface(NASKHB); spell.setTextColor(INK); spell.setGravity(Gravity.CENTER); spell.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); spellBox.addView(spell);
        TextView skip = btn("تخطّي", v -> endSpell()); skip.setLayoutParams(new LinearLayout.LayoutParams(-1, -2)); spellBox.addView(skip); spellBox.setOnClickListener(v -> endSpell());
        frame = new FrameLayout(this); // الصفحة المنزلقة تعلو الشاشة فلا تحرّك النص
        try { java.io.InputStream in = getAssets().open("spell.json"); byte[] bb = new byte[in.available()]; in.read(bb); in.close(); SP = new org.json.JSONObject(new String(bb, "UTF-8")); } catch (Exception e) { SP = null; }
        try { java.io.InputStream in2 = getAssets().open("quran.json"); byte[] b2 = new byte[in2.available()]; in2.read(b2); in2.close(); QJ = new org.json.JSONObject(new String(b2, "UTF-8")); } catch (Exception e) { QJ = null; }
        // الأزرار
        LinearLayout r2 = new LinearLayout(this); btnRow = r2; r2.setOrientation(LinearLayout.HORIZONTAL); r2.setPadding(0, dp(14), 0, dp(4));
        r2.addView(btnP("ابدأ القراءة", v -> go(6))); r2.addView(btn("إيقاف وإرسال", v -> stopAll(true))); r2.addView(btn("مسح", v -> { finals.clear(); partial = ""; draw(); }));
        root.addView(r2);
        stat = new TextView(this); stat.setTextSize(10); stat.setTextColor(MUTE); stat.setAlpha(0.7f); root.addView(stat);
        logv = new TextView(this); logv.setTextSize(9); logv.setTextColor(MUTE); logv.setAlpha(0.6f); logv.setMaxLines(2); root.addView(logv);
        root.setOnApplyWindowInsetsListener((v, ins) -> { v.setPadding(dp(16), ins.getSystemWindowInsetTop() + dp(10), dp(16), ins.getSystemWindowInsetBottom() + dp(10)); FrameLayout.LayoutParams fp = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM); fp.setMargins(dp(14), 0, dp(14), ins.getSystemWindowInsetBottom() + dp(84)); spellBox.setLayoutParams(fp); return ins; });
        frame.addView(root, new FrameLayout.LayoutParams(-1, -1)); { FrameLayout.LayoutParams fp0 = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM); fp0.setMargins(dp(14), 0, dp(14), dp(100)); frame.addView(spellBox, fp0); } setContentView(frame);
        root.requestApplyInsets();
        String itxt = getIntent().getStringExtra("item_text");
        if (itxt != null) {   // قطعة من انطلاقة: القراءة بنفس المحرك
            custom = true; LOC = getIntent().getStringExtra("lang") == null ? "ar-SA" : getIntent().getStringExtra("lang"); DISP = itxt; mode = 6; pi = 3;
            String[] dw = itxt.split(" "); StringBuilder rb = new StringBuilder();
            for (String w : dw) { String r = LOC.startsWith("en") ? w.toLowerCase().replaceAll("[^a-z']", "") : w.replaceAll("[\\u064B-\\u0652\\u0670\\u0640]", "").replaceAll("[.,!?؟،:;\"'()«»]", ""); if (r.isEmpty()) r = w; if (rb.length() > 0) rb.append(' '); rb.append(r); }
            REF = rb.toString(); st = new int[0]; ((View) chips[0].getParent()).setVisibility(View.GONE);
            stepIdx = getIntent().getIntExtra("step", 0); while (stepsRef.getChildCount() > 2) stepsRef.removeViewAt(stepsRef.getChildCount() - 1);
            credv.setVisibility(View.GONE); stat.setVisibility(View.GONE); logv.setVisibility(View.GONE);
            TextView lb = Ds.label(this, getIntent().getStringExtra("label") == null ? "" : getIntent().getStringExtra("label"), false); lb.setTextSize(19); lb.setGravity(Gravity.CENTER); lb.setPadding(0, dp(10), 0, 0); root.addView(lb, 1);
            btnRow.removeAllViews(); btnRow.addView(btnP("انْتَهَيْت", v -> doneRead()));
            prefetch(); h.postDelayed(() -> { if (!on) go(6); }, 700);
        }
        draw();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
    }

    // ══ صوت المساعدة لقطع انطلاقة: مقاطع وكلمات من خادم انطلاقة نفسه ══
    private org.json.JSONObject sylIdx, wrdIdx; private org.json.JSONArray tmArr; private volatile int csTok = 0;
    private java.io.File cfile(String path) { return new java.io.File(getCacheDir(), "c_" + path.replaceAll("[^A-Za-z0-9.]", "_")); }
    private java.io.File fetch(String path) {
        java.io.File f = cfile(path); if (f.exists() && f.length() > 0) return f;
        try { java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(Home.BASE + path).openConnection(); c.setConnectTimeout(8000); c.setReadTimeout(15000);
            try (java.io.InputStream in = c.getInputStream(); java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { byte[] b = new byte[8192]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); } return f; } catch (Exception e) { f.delete(); return null; }
    }
    private org.json.JSONObject jsonOf(String path) { try { java.io.File f = fetch(path); if (f == null) return null; return new org.json.JSONObject(new String(java.nio.file.Files.readAllBytes(f.toPath()), "UTF-8")); } catch (Exception e) { return null; } }
    private boolean isEn() { return LOC.startsWith("en"); }
    private String cleanW(String w) { return isEn() ? w.replaceAll("[^A-Za-z']", "").toLowerCase() : w.replaceAll("[^\\u0621-\\u064A\\u064B-\\u0652\\u0670]", ""); }
    /** نحمّل الفهارس وملفات كلمات القطعة مسبقاً كي لا يتأخر الصوت عند الخطأ. */
    private void prefetch() {
        final String id = getIntent().getStringExtra("item_id"); final String[] words = DISP.split(" ");
        new Thread(() -> {
            try {
                if (isEn()) wrdIdx = jsonOf("/wrd_en/index.json?v=4"); else { sylIdx = jsonOf("/syl/index.json?v=4"); wrdIdx = jsonOf("/wrd/index.json?v=4"); }
                try { java.io.File t = fetch("/audio/" + id + ".json?v=2"); if (t != null) tmArr = new org.json.JSONArray(new String(java.nio.file.Files.readAllBytes(t.toPath()), "UTF-8")); } catch (Exception ignored) {}
                fetch("/audio/" + id + ".mp3?v=2");
                for (String w : words) for (String[] c : clipsOf(cleanW(w))) if (c[0] != null) fetch(c[0]);
                h.post(() -> lg("جاهز: أصوات المساعدة"));
            } catch (Exception e) { h.post(() -> lg("prefetch " + e.getClass().getSimpleName())); }
        }).start();
    }
    /** مسارات ملفات الكلمة (مقاطعها + الكلمة كاملة) كمصفوفة [path, durMs, startMs]. الأخيرة هي الكلمة. */
    private java.util.List<String[]> clipsOf(String cw) {
        java.util.ArrayList<String[]> out = new java.util.ArrayList<>();
        try {
            if (isEn()) {
                org.json.JSONObject e = wrdIdx == null ? null : wrdIdx.optJSONObject(cw); if (e == null) return out;
                org.json.JSONArray s = e.optJSONArray("s"), b = e.optJSONArray("b"), n = e.optJSONArray("n");
                if (s != null && b != null) for (int j = 0; j + 1 < b.length(); j++) out.add(new String[]{"/wrd_en/" + s.optString(0) + ".mp3?v=4", String.valueOf((long) ((b.optDouble(j + 1) - b.optDouble(j)) * 1000) + 60), String.valueOf((long) (b.optDouble(j) * 1000))});
                if (n != null) out.add(new String[]{"/wrd_en/" + n.optString(0) + ".mp3?v=4", String.valueOf((long) (n.optDouble(1) * 1000) + 90), "0"});
            } else {
                for (String sy : Syl.split(cw)) { org.json.JSONArray e = sylIdx == null ? null : sylIdx.optJSONArray(sy); out.add(e == null ? new String[]{null, "0", "0"} : new String[]{"/syl/" + e.optString(0) + ".mp3?v=4", String.valueOf((long) (e.optDouble(1) * 1000) + 90), "0"}); }
                org.json.JSONArray w = wrdIdx == null ? null : wrdIdx.optJSONArray(cw); out.add(w == null ? new String[]{null, "0", "0"} : new String[]{"/wrd/" + w.optString(0) + ".mp3?v=4", String.valueOf((long) (w.optDouble(1) * 1000) + 90), "0"});
            }
        } catch (Exception ignored) {}
        return out;
    }
    /** تشغيل مقطع من ملف محلي من startMs لمدة durMs؛ يعيد بعد انتهائه. */
    private void playFile(java.io.File f, int startMs, long durMs, float vol, float speed) {
        final java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
        h.post(() -> { try { if (mp != null) { try { mp.release(); } catch (Exception ignored) {} } mp = new android.media.MediaPlayer(); mp.setDataSource(f.getAbsolutePath()); mp.prepare(); mp.setVolume(vol, vol);
            if (speed != 1f) try { mp.setPlaybackParams(mp.getPlaybackParams().setSpeed(speed)); } catch (Exception ignored) {}
            if (startMs > 0) { mp.setOnSeekCompleteListener(m -> m.start()); mp.seekTo(startMs); } else mp.start(); } catch (Exception e) { lg("clip " + e.getClass().getSimpleName()); } done.countDown(); });
        try { done.await(2, java.util.concurrent.TimeUnit.SECONDS); Thread.sleep((long) (durMs / speed)); } catch (InterruptedException ignored) {}
    }
    private void customSpell(final int k, final boolean manual, final int stk) {
        final String word = DISP.split(" ")[k], cw = cleanW(word); final int tok = ++csTok; ++spellTok; spellFor = k; muted = true; spellBox.setVisibility(View.VISIBLE); lg("مساعدة " + cw + (manual ? " (لمس)" : " (تلقائي)"));
        final String id = getIntent().getStringExtra("item_id"); final float vol = manual ? 0.8f : 0.4f;
        new Thread(() -> {
            try {
                java.util.List<String[]> cl = clipsOf(cw); String[] wordClip = cl.isEmpty() ? null : cl.get(cl.size() - 1); final java.util.List<String> sy = isEn() ? java.util.Collections.singletonList(word) : Syl.split(cw);
                // الكلمة كاملة: ملفها المنفصل، وإلا مقطعها من تسجيل القطعة
                Runnable sayWord = () -> {
                    h.post(() -> spell.setText(word));
                    java.io.File f = wordClip != null && wordClip[0] != null ? fetch(wordClip[0]) : null;
                    if (f != null) playFile(f, Integer.parseInt(wordClip[2]), Long.parseLong(wordClip[1]), vol, 1f);
                    else if (tmArr != null && k < tmArr.length()) { java.io.File r = fetch("/audio/" + id + ".mp3?v=2"); org.json.JSONArray t = tmArr.optJSONArray(k); if (r != null && t != null) playFile(r, (int) Math.max(0, (t.optDouble(0) - 0.03) * 1000), (long) ((t.optDouble(1) - t.optDouble(0) + 0.13) * 1000), vol, 0.85f); }
                };
                boolean syl = !isEn() && (!manual || stk >= 2);   // لمس كلمة صحيحة: الكلمة فقط
                if (manual) { sayWord.run(); }
                if (syl && cl.size() > 1) {
                    for (int j = 0; j < cl.size() - 1 && tok == csTok; j++) {
                        final int jj = j; h.post(() -> { SpannableStringBuilder b = new SpannableStringBuilder(); for (int q2 = 0; q2 < sy.size(); q2++) { int a = b.length(); b.append(sy.get(q2)); if (q2 == jj) b.setSpan(new ForegroundColorSpan(BAD), a, b.length(), 0); b.append(q2 < sy.size() - 1 ? " · " : ""); } spell.setText(b); });
                        String[] c = cl.get(j); java.io.File f = c[0] == null ? null : fetch(c[0]); if (f != null) playFile(f, Integer.parseInt(c[2]), Long.parseLong(c[1]), vol, 1f); else Thread.sleep(450);
                        Thread.sleep(120);
                    }
                    if (tok == csTok) sayWord.run();
                } else if (!manual && tok == csTok) sayWord.run();
                Thread.sleep(200);
            } catch (Exception e) { h.post(() -> lg("help " + e.getClass().getSimpleName())); }
            h.post(() -> { if (tok == csTok) endSpell(); });
        }).start();
    }
    /** تنتهي القراءة: نحوّل حالات الكلمات إلى رموز انطلاقة (0 صحيحة، 1 بدّلها، 2 تخطّاها، +4 تردّد) ونعيدها لشاشة التدفق. */
    private boolean readyToFinish() { int n = REF.split(" ").length, res = 0; for (int k = 0; k < n && k < st.length; k++) if (st[k] != 0) res++; return res >= Math.ceil(n * 0.7); }
    private void doneRead() {
        if (!custom || isFinishing()) return;
        if (!readyToFinish()) { hint("اقْرَأِ الْقِطْعَةَ أَوَّلًا ثُمَّ اضْغَطْ انْتَهَيْت"); return; }
        long secs = Math.max(1, (System.currentTimeMillis() - t0) / 1000); int n = REF.split(" ").length; int[] w = new int[n];
        for (int k = 0; k < n; k++) { int v = k < st.length ? st[k] : 0; w[k] = v == 1 ? 0 : v == 3 ? 1 : v == 2 ? 4 : 2; }
        on = false; stopAll(false);
        Intent r = new Intent(); r.putExtra("w", w); r.putExtra("secs", (int) secs); setResult(RESULT_OK, r); finish();
    }
    private void quitRead() {
        new android.app.AlertDialog.Builder(this).setMessage("تُنْهِي التَّمْرِينَ الآنَ؟ لَنْ يُحْفَظَ شَيْءٌ.").setPositiveButton("نَعَم", (d, x) -> { on = false; stopAll(false); setResult(RESULT_CANCELED); finish(); }).setNegativeButton("لا", null).show();
    }
    @Override public void onBackPressed() { if (custom) quitRead(); else super.onBackPressed(); }

    /** صفحة منزلقة من الأسفل: تظهر وتختفي بحركة فوق الشاشة دون أن تحرّك مكوّنات الصفحة. */
    private class Sheet extends LinearLayout {
        private boolean hiding = false;
        Sheet(android.content.Context c) { super(c); super.setVisibility(View.GONE); }
        @Override public void setVisibility(int v) {
            if (v == View.VISIBLE) {
                hiding = false; animate().cancel();
                if (getVisibility() != View.VISIBLE) { super.setVisibility(View.VISIBLE); setTranslationY(dp(260)); setAlpha(0f); }
                animate().translationY(0).alpha(1f).setDuration(240).start();
            } else if (getVisibility() == View.VISIBLE && !hiding) {
                hiding = true; animate().cancel();
                animate().translationY(dp(260)).alpha(0f).setDuration(200).withEndAction(() -> { if (hiding) { hiding = false; Sheet.super.setVisibility(View.GONE); } }).start();
            } else if (getVisibility() != View.VISIBLE) super.setVisibility(v);
        }
    }
    private void pick(int q) { stopAll(false); pi = q; REF = PREF[q]; DISP = PDISP[q]; LOC = PLOC[q]; mode = 6; finals.clear(); partial = ""; st = new int[0]; draw(); lg("قطعة: " + PNAME[q]); }
    private static final int BG = Ds.BG, CARD = Ds.CARD, INK = Ds.INK, MUTE = Ds.MUTE, LINE = Ds.LINE, ACC = Ds.ACC, ACC2 = Ds.ACC2, ACCSOFT = Ds.ACCSOFT, OK = Ds.OK, BAD = Ds.BAD, DOUBT = Ds.DOUBT;
    private Typeface NASKH, NASKHB, READEX, READEX_EN; private View[] stepBars; private LinearLayout stepsRef; private TextView[] chips;
    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }
    private android.graphics.drawable.GradientDrawable box(int fill, int stroke, int radiusDp) { android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setColor(fill); g.setStroke(dp(2), stroke); g.setCornerRadius(dp(radiusDp)); return g; }
    /** زر ثلاثي الأبعاد كأزرار ثبات: ظلّ سفلي بلون أغمق. */
    private android.graphics.drawable.Drawable d3(int fill, int shadow, int stroke) {
        android.graphics.drawable.GradientDrawable sh = new android.graphics.drawable.GradientDrawable(); sh.setColor(shadow); sh.setCornerRadius(dp(18));
        android.graphics.drawable.GradientDrawable top = new android.graphics.drawable.GradientDrawable(); top.setColor(fill); top.setCornerRadius(dp(18)); if (stroke != 0) top.setStroke(dp(2), stroke);
        android.graphics.drawable.LayerDrawable ld = new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[]{sh, top}); ld.setLayerInset(0, 0, dp(5), 0, 0); ld.setLayerInset(1, 0, 0, 0, dp(5)); return ld;
    }
    private TextView btnP(String t, View.OnClickListener l) { TextView x = Ds.button(this, t, Ds.Kind.PRIMARY, l); x.setLayoutParams(Ds.weight(this)); return x; }
    private TextView btn(String t, View.OnClickListener l) { TextView x = Ds.button(this, t, Ds.Kind.SECONDARY, l); x.setLayoutParams(Ds.weight(this)); return x; }

    private void lg(String s) { android.util.Log.d("LABN", s); long t = (System.currentTimeMillis() - t0) / 100; String l = (t / 10.0) + "s " + s; log.append(l).append('\n'); if (log.length() > 3000) log.delete(0, 1000); logv.setText(l + "\n" + logv.getText().toString().split("\n", 6)[0]); }

    private void draw() {
        StringBuilder sb = new StringBuilder(); for (String f : finals) sb.append(f).append(' '); sb.append(partial);
        if (mode == 6) { txt.setText(readingSpan(sb.toString())); credits(); intervene(); txt.setMovementMethod(LinkMovementMethod.getInstance()); txt.setHighlightColor(Color.TRANSPARENT); }
        else txt.setText(sb.length() == 0 ? "اختر نمطاً وتكلّم…" : sb.toString());
        String all = sb.toString().trim(); String tail = all.length() > 42 ? all.substring(all.length() - 42) : all;
        now.setText(on ? (all.isEmpty() ? "🎙  نسمعك… ابدأ القراءة" : "🎙  " + tail) : "متوقف");
        txt.setTypeface(LOC.startsWith("en") ? READEX_EN : NASKH); txt.setLayoutDirection(LOC.startsWith("en") ? View.LAYOUT_DIRECTION_LTR : View.LAYOUT_DIRECTION_RTL); txt.setTextSize(LOC.startsWith("en") ? 26 : 30);
        for (int i = 0; i < chips.length; i++) { boolean sel = i == pi; Ds.setChip(chips[i], sel); }
        int nWords = REF.split(" ").length, gc = 0; for (int v : st) if (v == 1) gc++; int lit = Math.min(5, (gc * 5 + nWords - 1) / Math.max(1, nWords));
        if (custom) { Ds.setSteps(stepsRef, stepIdx, true); int nW = REF.split(" ").length; int resolved = 0; for (int q9 = 0; q9 < st.length && q9 < nW; q9++) if (st[q9] != 0) resolved++; if (on && !finishing && st.length >= nW && st[nW - 1] == 1 && resolved >= Math.ceil(nW * 0.7)) { finishing = true; h.postDelayed(this::doneRead, 1300); } } else Ds.setSteps(stepsRef, lit, on);
        sv.post(() -> sv.fullScroll(View.FOCUS_DOWN));
        stat.setText("نمط " + mode + " · " + (on ? "يستمع" : "متوقف") + " · جلسات " + sessions + " · نتائج " + results + " · أخطاء " + errors + " [" + errCodes + "] · زمن ميت " + (deadTotal / 1000.0) + "s · أطول فجوة " + (maxGap / 1000.0) + "s");
    }

    private void go(int m) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1); return; }
        stopAll(false);
        mode = m; on = true; stuckMute = stuckSpell = 0; h.removeCallbacks(guard); h.postDelayed(guard, 1000); sessions = errors = results = 0; deadTotal = maxGap = 0; errCodes.setLength(0); log.setLength(0); t0 = System.currentTimeMillis(); endAt = t0; finals.clear(); partial = ""; tl.setLength(0); pcmAll.reset();
        if (m == 3 && !(Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this))) { lg("on-device غير متاح"); on = false; stat.setText("نمط 3 غير متاح على هذا الجهاز"); return; }
        paused = false; spellBox.setVisibility(View.GONE); st = new int[0]; spelled.clear(); spellTok++; credits = 2; greenCount = 0; java.util.Arrays.fill(greenSeen, false); java.util.Arrays.fill(errAt, 0);
        if (m == 2 && Build.VERSION.SDK_INT < 33) { lg("segmented يحتاج 13+"); on = false; stat.setText("نمط 2 يحتاج أندرويد 13"); return; }
        if (m == 5) { if (Build.VERSION.SDK_INT < 33) { on = false; stat.setText("نمط 5 يحتاج أندرويد 13"); return; } startMic(); }
        if (m == 6 && Build.VERSION.SDK_INT >= 33) startMic();
        startSession();
    }

    private void startMic() {
        q.clear(); micOn = true;
        new Thread(() -> {
            AudioRecord a = null;
            try {
                int mb = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                a = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(mb, 32000) * 2);
                a.startRecording(); ar = a; short[] buf = new short[1600];
                while (micOn) { int n = a.read(buf, 0, buf.length); if (n <= 0) continue; byte[] b = new byte[n * 2]; if (!muted) for (int k = 0; k < n; k++) { b[2 * k] = (byte) (buf[k] & 0xff); b[2 * k + 1] = (byte) ((buf[k] >> 8) & 0xff); } q.offer(b); if (pcmAll.size() < 16000 * 2 * 90) synchronized (pcmAll) { pcmAll.write(b, 0, b.length); } }
            } catch (Throwable e) { h.post(() -> lg("mic fail " + e)); }
            finally { try { if (a != null) { a.stop(); a.release(); } } catch (Exception ignored) {} }
        }).start();
    }

    private void startSession() {
        if (!on || paused) return;
        try {
            if (sr != null) { try { sr.destroy(); } catch (Exception ignored) {} }
            sr = (mode == 3 && Build.VERSION.SDK_INT >= 33) ? SpeechRecognizer.createOnDeviceSpeechRecognizer(this) : (mode >= 10 ? SpeechRecognizer.createSpeechRecognizer(this, svcs.get(mode - 10)) : SpeechRecognizer.createSpeechRecognizer(this));
            sr.setRecognitionListener(new L());
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, LOC);
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60000L);
            if (mode == 2 && Build.VERSION.SDK_INT >= 33) i.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, true);
            if ((mode == 5 || mode == 6) && Build.VERSION.SDK_INT >= 33) {
                final ParcelFileDescriptor[] pp = ParcelFileDescriptor.createPipe(); final int my = ++sid;
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pp[0]);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16000);
                new Thread(() -> { try (OutputStream o = new ParcelFileDescriptor.AutoCloseOutputStream(pp[1])) { while (sid == my && on) { byte[] b = q.poll(100, TimeUnit.MILLISECONDS); if (b != null) o.write(b); } } catch (Exception e) { h.post(() -> lg("pipe " + e.getClass().getSimpleName())); } }).start();
            }
            sessions++; lg("start s" + sessions + " q=" + q.size()); sr.startListening(i);
        } catch (Throwable e) { lg("throw " + e); errors++; errCodes.append('T'); h.postDelayed(this::startSession, 500); }
        draw();
    }

    private void sessionEnded(String why) {
        if (endAt == 0 || readyAt > endAt) endAt = System.currentTimeMillis();
        lg("end:" + why);
        if (partial.length() > 0) { finals.add(partial); partial = ""; }
        sid++;
        if (on) h.postDelayed(this::startSession, 50);
        draw();
    }

    private class L implements RecognitionListener {
        public void onReadyForSpeech(Bundle p) { readyAt = System.currentTimeMillis(); long gap = readyAt - endAt; if (sessions > 1 && endAt > 0) { deadTotal += gap; if (gap > maxGap) maxGap = gap; } lg("ready gap=" + gap); draw(); }
        public void onBeginningOfSpeech() { lg("speech"); }
        public void onRmsChanged(float v) {}
        public void onBufferReceived(byte[] b) {}
        public void onEndOfSpeech() { lg("eos"); endAt = System.currentTimeMillis(); }
        public void onError(int e) { errors++; if (errCodes.length() < 60) errCodes.append(e).append(','); lg("err " + e); sessionEnded("err" + e); }
        public void onResults(Bundle r) { ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); results++; if (a != null && !a.isEmpty()) { finals.add(a.get(0)); partial = ""; } lg("final"); sessionEnded("res"); }
        public void onPartialResults(Bundle r) { ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty()) { commitIfNewUtterance(a.get(0)); partial = a.get(0); results++; tl.append((System.currentTimeMillis() - t0) / 100).append(':').append(partial.split("\\s+").length).append(' '); draw(); } }
        public void onEvent(int t, Bundle p) {}
        public void onSegmentResults(Bundle r) { ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty()) { finals.add(a.get(0)); partial = ""; } results++; lg("segment"); draw(); }
        public void onEndOfSegmentedSession() { lg("seg-end"); sessionEnded("segend"); }
    }

    static String strip(String w) { return w.length() > 3 && w.startsWith("ال") ? w.substring(2) : w; }
    static int lev(String a, String b) { int[] p = new int[b.length() + 1], c = new int[b.length() + 1]; for (int j = 0; j <= b.length(); j++) p[j] = j; for (int i = 1; i <= a.length(); i++) { c[0] = i; for (int j = 1; j <= b.length(); j++) c[j] = Math.min(Math.min(c[j - 1], p[j]) + 1, p[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1)); int[] t = p; p = c; c = t; } return p[b.length()]; }
    static double subCost(String a, String b) { if (a.equals(b)) return 0; String x = strip(a), y = strip(b); if (x.equals(y)) return 0.2; int d = lev(x, y); int ml = Math.min(x.length(), y.length()); if (ml >= 3 && (x.startsWith(y) || y.startsWith(x))) return 0.3; return ml >= 5 && d <= Math.max(1, ml / 4) ? 0.3 : 1.0; }

    /** المرحلة 2: محاذاة الكلمات المسموعة مع القطعة. 0 لم يُقرأ بعد، 1 صحيحة (أخضر)، 2 مشكوك (رصاصي)، 3 خطأ مؤكد (أحمر). */
    private int cur = 0;
    static boolean eq(String a, String b) { return subCost(a, b) == 0; }
    static boolean near(String a, String b) { return subCost(a, b) < 1; }
    /** تتبّع المؤشر: يتقدّم مع القارئ، ويقفز معه أماماً أو خلفاً (بشرط تأكيد الكلمة التالية). 0 لم يُقرأ، 1 صحيحة، 2 مشكوك، 3 خطأ. */
    private int[] align() {
        String[] R = norm(REF), h = norm(fullText()); int n = R.length, m = h.length;
        StringBuilder fs = new StringBuilder(); for (String f : finals) fs.append(f).append(' ');
        int fc = norm(fs.toString()).length; int[] st = new int[n]; int c = 0, j = 0;
        while (j < m) {
            String w = h[j], nx = j + 1 < m ? h[j + 1] : null; int p = -1;
            for (int q = c; q < Math.min(n, c + 5); q++) if (eq(R[q], w)) { p = q; break; }
            if (p < 0) for (int q = 0; q < n; q++) {
                if (q >= c && q < c + 5) continue;
                if (!eq(R[q], w)) continue;
                boolean conf = nx != null && q + 1 < n && near(R[q + 1], nx);
                if (!conf && nx == null && w.length() >= 4) { int u = 0; for (String x : R) if (eq(x, w)) u++; conf = u == 1; }
                if (conf) { p = q; break; }
            }
            if (p >= 0) { if (p >= c && p - c <= 2) for (int g = c; g < p; g++) if (st[g] == 0) st[g] = 2; st[p] = 1; c = p + 1; j++; continue; }
            int q2 = -1; for (int q = c; q < Math.min(n, c + 3); q++) if (near(R[q], w)) { q2 = q; break; }
            if (q2 >= 0) { if (q2 - c <= 2) for (int g = c; g < q2; g++) if (st[g] == 0) st[g] = 2; st[q2] = 2; c = q2 + 1; j++; continue; }
            if (c < n && !(nx != null && near(R[c], nx))) { st[c] = j < fc ? 3 : 2; c++; }
            j++;
        }
        for (int k = 0; k < n; k++) if (st[k] == 3 && !(k > 0 && st[k - 1] == 1 && k < n - 1 && st[k + 1] == 1)) st[k] = 2;
        cur = c; return st;
    }

    private int lastCur = 0; private long jumpUntil = 0;
    private SpannableStringBuilder readingSpan(String heard) {
        st = align();
        if (cur != lastCur) { if (cur > lastCur + 1 || cur < lastCur) { jumpUntil = System.currentTimeMillis() + 1100; h.postDelayed(() -> { if (on && !paused) draw(); }, 1150); } lastCur = cur; } String[] w = DISP.split(" "); SpannableStringBuilder sb = new SpannableStringBuilder();
        for (int k = 0; k < w.length; k++) {
            final int kk = k; int a = sb.length(); sb.append(w[k]);
            final int col = k >= st.length ? INK : (st[k] == 1 ? OK : st[k] == 2 ? DOUBT : st[k] == 3 ? BAD : INK);
            sb.setSpan(new ClickableSpan() { public void onClick(View v) { spell(kk, true); } public void updateDrawState(TextPaint t) { t.setColor(col); t.setUnderlineText(false); } }, a, sb.length(), 0);
            if (k < st.length && (st[k] == 2 || st[k] == 3)) sb.setSpan(new StyleSpan(android.graphics.Typeface.BOLD), a, sb.length(), 0);
            if (k == cur && on) {
                boolean jmp = System.currentTimeMillis() < jumpUntil;
                sb.setSpan(new android.text.style.BackgroundColorSpan(Color.parseColor(jmp ? "#FFC85A" : "#FFE9B8")), a, sb.length(), 0);
                sb.setSpan(new UnderlineSpan(), a, sb.length(), 0); sb.setSpan(new StyleSpan(android.graphics.Typeface.BOLD), a, sb.length(), 0);
                if (jmp) sb.setSpan(new android.text.style.RelativeSizeSpan(1.12f), a, sb.length(), 0);
            }
            sb.append("  ");
        }
        // النص المسموع لا يُعرض هنا: شريط الأخبار يكفي
        return sb;
    }

    /** المرحلة 3: تهجئة بأصوات ElevenLabs المخزّنة (مقاطع ثم الكلمة). تبدأ تلقائياً عند أول خطأ مؤكد، قابلة للتخطي. */
    private TextView credv; private int credits = 2, greenCount = 0; private final boolean[] greenSeen = new boolean[128];
    private void hint(String msg) { android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_SHORT).show(); }
    /** حارس: لا يبقى الميكروفون مكتوماً ولا تبقى التهجئة معلّقة إن تعثّر مقطع صوتي. */
    private int stuckMute = 0, stuckSpell = 0;
    private final Runnable guard = new Runnable() { public void run() {
        if (!on) return;
        if (muted && spellFor < 0) { if (++stuckMute >= 4) { muted = false; stuckMute = 0; lg("حارس: فكّ الكتم"); } } else stuckMute = 0;
        if (spellFor >= 0) { if (++stuckSpell >= 30) { stuckSpell = 0; lg("حارس: إنهاء تهجئة معلّقة"); endSpell(); muted = false; } } else stuckSpell = 0;
        h.postDelayed(this, 1000);
    } };
    private void note(String msg) { spell.setText(msg); spellBox.setVisibility(View.VISIBLE); final int t = spellTok; h.postDelayed(() -> { if (spellFor < 0 && t == spellTok) spellBox.setVisibility(View.GONE); }, 1800); }
    /** رصيد الاستماع: كل 3 كلمات جديدة صحيحة = استماع واحد. الكلمات غير المحاوَلة مقفلة. */
    private void credits() {
        for (int k = 0; k < st.length && k < greenSeen.length; k++) if (st[k] == 1 && !greenSeen[k]) { greenSeen[k] = true; greenCount++; if (greenCount % 3 == 0 && credits < 3) credits++; }
        credv.setText("🔊 " + credits + "  ·  " + (greenCount % 3) + "/3");
    }
    private long[] errAt = new long[128]; private long lastSpellEnd = 0; private boolean recheck = false;
    /** تدخّل سريع: كلمة رصاصية أو حمراء قرأها للتو وبقيت كذلك 0.6 ثانية. رصاصية: تُنطق الكلمة فقط. حمراء: مقاطع ثم الكلمة. */
    private void intervene() {
        if (mode != 6 || !on || pi == 1) return;
        long now = System.currentTimeMillis(); boolean wait = false;
        for (int k = 0; k < st.length && k < errAt.length; k++) {
            if (st[k] < 2) { errAt[k] = 0; if (st[k] == 1) spelled.remove(k); continue; }
            if (k < cur - 3 || k > cur - 1) continue;
            if (errAt[k] == 0) errAt[k] = now;
            if (spelled.contains(k) || spellFor >= 0 || now - lastSpellEnd < 2500) continue;
            if (now - errAt[k] >= 600) { spelled.add(k); spell(k, false); break; } else wait = true;
        }
        if (wait && !recheck) { recheck = true; h.postDelayed(() -> { recheck = false; draw(); }, 650); }
    }
    private volatile boolean muted = false; private long lastPartialAt = 0;
    /** في الجلسة الواحدة يبدأ المحرك نصاً جديداً بعد كل صمت: نحفظ السابق قبل أن يُستبدل. */
    private void commitIfNewUtterance(String nw) {
        long now = System.currentTimeMillis(); String[] pw = partial.trim().isEmpty() ? new String[0] : partial.trim().split("\\s+"), nn = nw.trim().split("\\s+");
        boolean restart = pw.length > 0 && (nn.length + 1 < pw.length || (now - lastPartialAt > 2500 && !nn[0].equals(pw[0])));
        if (restart) { finals.add(partial); partial = ""; }
        lastPartialAt = now;
    }
    private void spell(int k, boolean manual) {
        if (mode != 6) return;
        if (manual) {
            if (k >= st.length || st[k] == 0) { hint("🔒 اقرأ هذه الكلمة أولاً ثم المسها"); return; }
            if (credits <= 0) { hint("اقرأ " + (3 - greenCount % 3) + " كلمات صحيحة لتسمع من جديد"); return; }
            credits--; credits(); if (spellFor >= 0) endSpell();
        } else if (!on || spellFor >= 0 || k >= st.length || st[k] < 2) return;
        final int stk = k < st.length ? st[k] : 0;
        if (custom) { customSpell(k, manual, stk); return; }
        if (pi == 2) { quranPlay(k, manual); return; }
        final String word = DISP.split(" ")[k]; org.json.JSONObject o = null; try { if (SP != null) o = SP.optJSONObject(word); } catch (Exception ignored) {}
        final org.json.JSONObject info = o; final int tok = ++spellTok;
        final List<String> u = new ArrayList<>(); final List<String> files = new ArrayList<>(); final List<Long> durs = new ArrayList<>(); String wfile = null; final long[] wdur = {900L};
        try {
            if (info != null) { org.json.JSONArray t = info.getJSONArray("t"), sa = info.getJSONArray("s"); for (int q2 = 0; q2 < t.length(); q2++) { u.add(t.getString(q2)); org.json.JSONArray c = sa.isNull(q2) ? null : sa.getJSONArray(q2); files.add(c == null ? null : c.getString(0)); durs.add(c == null ? 250L : (long) (c.getDouble(1) * 1000)); } if (!info.isNull("w")) { wfile = info.getJSONArray("w").getString(0); wdur[0] = (long) (info.getJSONArray("w").getDouble(1) * 1000); } }
        } catch (Exception e) { u.clear(); files.clear(); durs.clear(); }
        if (u.isEmpty()) { for (int c = 0; c < word.length(); c++) { char ch = word.charAt(c); boolean mark = (ch >= 0x064B && ch <= 0x0652) || ch == 0x0670; if (mark && !u.isEmpty()) u.set(u.size() - 1, u.get(u.size() - 1) + ch); else u.add(String.valueOf(ch)); files.add(null); durs.add(600L); } }
        final String wf = wfile;
        spellFor = k; muted = true;
        spellBox.setVisibility(View.VISIBLE); lg("spell " + word);
        final int[] idx = {manual ? -1 : 0};
        Runnable step = new Runnable() { public void run() {
            if (spellFor < 0 || tok != spellTok) return;
            if (idx[0] < 0) { spell.setText(word); play(wf, wdur[0]); idx[0] = stk >= 2 ? 0 : u.size() + 1; h.postDelayed(this, wdur[0] + 250); }
            else if (idx[0] < u.size()) {
                SpannableStringBuilder b = new SpannableStringBuilder(); for (int q2 = 0; q2 < u.size(); q2++) { int a = b.length(); b.append(u.get(q2)); if (q2 == idx[0]) { b.setSpan(new ForegroundColorSpan(BAD), a, b.length(), 0); b.setSpan(new RelativeSizeSpan(1.3f), a, b.length(), 0); } b.append(q2 < u.size() - 1 ? " - " : ""); } spell.setText(b);
                long d = durs.get(idx[0]); play(files.get(idx[0]), d); idx[0]++; h.postDelayed(this, d + 60);
            } else if (idx[0] == u.size()) { spell.setText(word); play(wf, wdur[0]); idx[0]++; h.postDelayed(this, wdur[0] + 200); }
            else endSpell();
        } };
        h.post(step);
    }

    /** القرآن: يسمع الطفل صوت الشيخ لا التهجئة. تدخّل تلقائي = الآية كاملة بصوت خافت. لمس كلمة = الكلمة وحدها. */
    private void quranPlay(int k, boolean manual) {
        try {
            if (QJ == null) return; org.json.JSONArray ay = QJ.getJSONArray("ayat"); int base = 0, ai = -1, wi = 0, n = 0;
            for (int a = 0; a < ay.length(); a++) { n = ay.getJSONObject(a).getInt("n"); if (k < base + n) { ai = a; wi = k - base; break; } base += n; }
            if (ai < 0) return;
            org.json.JSONObject o = ay.getJSONObject(ai); org.json.JSONArray fs = o.getJSONArray("fs");
            double s0 = manual ? fs.getJSONArray(wi).getDouble(0) : fs.getJSONArray(0).getDouble(0), e0 = manual ? fs.getJSONArray(wi).getDouble(1) : fs.getJSONArray(fs.length() - 1).getDouble(1);
            final int ms = (int) (Math.max(0, s0 - 0.05) * 1000); final long dur = (long) ((e0 - s0) * 1000) + 250;
            String[] w = DISP.split(" "); SpannableStringBuilder b = new SpannableStringBuilder();
            for (int q = base; q < base + n && q < w.length; q++) { int a0 = b.length(); b.append(w[q]); if (q == k) { b.setSpan(new ForegroundColorSpan(BAD), a0, b.length(), 0); b.setSpan(new RelativeSizeSpan(1.2f), a0, b.length(), 0); } b.append(" "); }
            if (manual) { b.clear(); b.append(w[k]); }
            spell.setText(b); spellBox.setVisibility(View.VISIBLE); spellFor = k; muted = true; final int tok = ++spellTok;
            if (mp != null) { try { mp.release(); } catch (Exception ignored) {} }
            android.content.res.AssetFileDescriptor fd = getAssets().openFd(o.getString("f") + ".mp3"); mp = new android.media.MediaPlayer(); mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength()); fd.close(); mp.prepare();
            float vol = manual ? 0.7f : 0.4f; mp.setVolume(vol, vol); mp.setOnSeekCompleteListener(m -> m.start()); mp.seekTo(ms);
            lg("quran " + (manual ? "word" : "ayah") + " " + (ai + 1) + ":" + (wi + 1));
            h.postDelayed(() -> { if (tok == spellTok) endSpell(); }, dur + 200);
        } catch (Exception e) { lg("quran " + e.getClass().getSimpleName()); endSpell(); }
    }

    private void play(String f, long ms) {
        if (f == null) return;
        try { if (mp != null) { try { mp.release(); } catch (Exception ignored) {} }
            android.content.res.AssetFileDescriptor fd = getAssets().openFd(f + ".mp3"); mp = new android.media.MediaPlayer(); mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength()); fd.close(); mp.prepare(); mp.setVolume(0.35f, 0.35f); muted = true; mp.start();
            h.postDelayed(() -> muted = false, ms + 150);
        } catch (Exception e) { lg("play " + e.getClass().getSimpleName()); }
    }

    private void endSpell() {
        if (spellFor < 0) return; csTok++; spellTok++; spellFor = -1; muted = false; lastSpellEnd = System.currentTimeMillis(); spellBox.setVisibility(View.GONE);
        if (mp != null) { try { mp.release(); } catch (Exception ignored) {} mp = null; }
    }

    private String fullText() { StringBuilder sb = new StringBuilder(); for (String f : finals) sb.append(f).append(' '); sb.append(partial); return sb.toString().trim(); }
    static String[] norm(String t) { String x = t.replaceAll("[\\u064B-\\u065F\\u0640]", "").replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه').toLowerCase().replaceAll("[^\\p{L}\\s]", " ").trim(); return x.isEmpty() ? new String[0] : x.split("\\s+"); }
    private static int lcs(String[] a, String[] b) { int[][] d = new int[a.length + 1][b.length + 1]; for (int i = 1; i <= a.length; i++) for (int j = 1; j <= b.length; j++) d[i][j] = a[i - 1].equals(b[j - 1]) ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; }

    private void stopAll(boolean send) {
        boolean was = on; on = false; micOn = false; sid++; paused = false; spellBox.setVisibility(View.GONE);
        if (sr != null) { try { sr.stopListening(); sr.destroy(); } catch (Exception ignored) {} sr = null; }
        if (was && send) {
            long secs = (System.currentTimeMillis() - t0) / 1000;
            String full = fullText(); String[] hw = norm(full), rw = norm(REF); int hit = lcs(rw, hw);
            send("p" + PNAME[pi] + " m" + mode + (mode >= 10 ? svcs.get(mode - 10).getPackageName().replace("com.google.android.", "g.").replace("com.samsung.android.", "s.") : "") + " " + Build.MODEL + " a" + Build.VERSION.SDK_INT + " " + secs + "s S" + sessions + " E" + errors + "[" + errCodes + "] dead" + (deadTotal / 1000) + "s max" + (maxGap / 1000.0) + "s G" + cnt(1) + "Y" + cnt(2) + "R" + cnt(3) + " w" + hw.length + " hit" + hit + "/" + rw.length);
            final String body = "{\"mode\":\"" + mode + "\",\"dev\":" + org.json.JSONObject.quote(Build.MODEL) + ",\"secs\":" + secs + ",\"sessions\":" + sessions + ",\"errors\":" + org.json.JSONObject.quote(errCodes.toString()) + ",\"text\":" + org.json.JSONObject.quote(full) + ",\"tl\":" + org.json.JSONObject.quote(tl.toString()) + ",\"log\":" + org.json.JSONObject.quote(log.length() > 20000 ? log.substring(log.length() - 20000) : log.toString()) + "}";
            final byte[] pcm; synchronized (pcmAll) { pcm = pcmAll.toByteArray(); }
            new Thread(() -> { post("https://talaqa.wardyat.net/api/lab", body.getBytes(java.nio.charset.StandardCharsets.UTF_8), "application/json"); if (pcm.length > 1000) post("https://talaqa.wardyat.net/api/vaudio?kid=lab" + mode, android.util.Base64.encodeToString(pcm, android.util.Base64.NO_WRAP).getBytes(), "text/plain"); }).start();
        }
        draw();
    }

    private int cnt(int v) { int c = 0; for (int x : st) if (x == v) c++; return c; }
    private void post(String u, byte[] b, String ct) { try { HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection(); c.setRequestMethod("POST"); c.setDoOutput(true); c.setRequestProperty("Content-Type", ct); c.setConnectTimeout(8000); try (OutputStream o = c.getOutputStream()) { o.write(b); } c.getResponseCode(); c.disconnect(); } catch (Exception ignored) {} }

    private void send(final String msg) {
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL("https://talaqa.wardyat.net/api/diag").openConnection();
                c.setRequestMethod("POST"); c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json"); c.setConnectTimeout(8000);
                String body = "{\"kid\":\"lab\",\"ev\":\"lab:native\",\"msg\":" + org.json.JSONObject.quote(msg.length() > 155 ? msg.substring(0, 155) : msg) + ",\"pf\":\"android\",\"v\":\"labn1\"}";
                try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes("UTF-8")); }
                c.getResponseCode(); c.disconnect();
                h.post(() -> logv.setText("أُرسل السجل ✓"));
            } catch (Exception e) { h.post(() -> logv.setText("فشل الإرسال " + e)); }
        }).start();
    }

    @Override protected void onDestroy() { stopAll(false); super.onDestroy(); }
}
