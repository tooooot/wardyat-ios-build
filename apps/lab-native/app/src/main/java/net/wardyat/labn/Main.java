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
    private static final String REF = "دخلت المتجر مع أخي أردنا شراء حذاء رياضي وجدنا حذاء جميلا بسعر مناسب";
    private static final String DISP = "دَخَلْتُ الْمَتْجَرَ مَعَ أَخِي أَرَدْنَا شِرَاءَ حِذَاءٍ رِيَاضِي وَجَدْنَا حِذَاءً جَمِيلاً بِسِعْرٍ مُنَاسِبٍ";
    private int[] st = new int[0]; private boolean paused = false; private TextToSpeech tts; private TextView spell; private int spellFor = -1;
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
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(24, 48, 24, 24);
        root.setBackgroundColor(Color.parseColor("#FBF8F1"));
        TextView title = new TextView(this); title.setText("مختبر التفريغ — أندرويد الأصلي"); title.setTextSize(18); title.setTextColor(Color.BLACK); root.addView(title);
        TextView ref = new TextView(this); ref.setText("اقرأ: دخلتُ المتجرَ مع أخي. أردنا شراءَ حذاءٍ رياضي. وجدنا حذاءً جميلاً بسعرٍ مناسب. (وقفة 5 ثوانٍ بين كل جملتين)"); ref.setTextSize(15); ref.setTextColor(Color.parseColor("#6b7a70")); ref.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); root.addView(ref);
        txt = new TextView(this); txt.setTextSize(24); txt.setTextColor(Color.parseColor("#1d2a22")); txt.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); txt.setGravity(Gravity.START);
        now = new TextView(this); now.setTextSize(30); now.setTypeface(null, android.graphics.Typeface.BOLD); now.setTextColor(Color.parseColor("#1f7a4d")); now.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); now.setMinLines(2); now.setText("…"); root.addView(now);
        sv = new ScrollView(this); sv.addView(txt); root.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        spell = new TextView(this); spell.setTextSize(34); spell.setGravity(Gravity.CENTER); spell.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); spell.setVisibility(View.GONE); spell.setBackgroundColor(Color.parseColor("#EFE8D6")); root.addView(spell);
        tts = new TextToSpeech(this, ok -> { if (ok == TextToSpeech.SUCCESS) { try { tts.setLanguage(new Locale("ar")); tts.setSpeechRate(0.7f); } catch (Exception ignored) {} } });
        stat = new TextView(this); stat.setTextSize(13); stat.setTextColor(Color.DKGRAY); root.addView(stat);
        logv = new TextView(this); logv.setTextSize(10); logv.setTextColor(Color.GRAY); logv.setMaxLines(6); root.addView(logv);
        LinearLayout r1 = new LinearLayout(this); r1.setOrientation(LinearLayout.HORIZONTAL);
        r1.addView(btn("قراءة ✦", v -> go(6))); r1.addView(btn("1 عادي", v -> go(1))); r1.addView(btn("2 مقطّع", v -> go(2))); r1.addView(btn("3 على الجهاز", v -> go(3))); r1.addView(btn("5 صوتنا", v -> go(5)));
        root.addView(r1);
        LinearLayout r2 = new LinearLayout(this); r2.setOrientation(LinearLayout.HORIZONTAL);
        r2.addView(btn("إيقاف وإرسال", v -> stopAll(true))); r2.addView(btn("مسح", v -> { finals.clear(); partial = ""; draw(); }));
        root.addView(r2);
        try { for (ResolveInfo ri : getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0)) svcs.add(new ComponentName(ri.serviceInfo.packageName, ri.serviceInfo.name)); } catch (Exception ignored) {}
        LinearLayout r3 = new LinearLayout(this); r3.setOrientation(LinearLayout.VERTICAL);
        TextView hd = new TextView(this); hd.setText("محركات التعرّف المثبتة على الجوال (جرّب كل واحد):"); hd.setTextSize(12); r3.addView(hd);
        for (int k = 0; k < svcs.size(); k++) { final int kk = k; String nm = svcs.get(k).getPackageName(); r3.addView(btn("4." + (k + 1) + " " + nm.replace("com.google.android.", "g.").replace("com.samsung.android.", "s."), v -> go(10 + kk))); }
        if (svcs.isEmpty()) { TextView no = new TextView(this); no.setText("لا محركات ظاهرة"); r3.addView(no); }
        root.addView(r3);
        root.setOnApplyWindowInsetsListener((v, ins) -> { v.setPadding(24, ins.getSystemWindowInsetTop() + 16, 24, ins.getSystemWindowInsetBottom() + 16); return ins; });
        setContentView(root);
        root.requestApplyInsets();
        draw();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
    }

    private Button btn(String t, View.OnClickListener l) { Button x = new Button(this); x.setText(t); x.setOnClickListener(l); x.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)); return x; }

    private void lg(String s) { long t = (System.currentTimeMillis() - t0) / 100; String l = (t / 10.0) + "s " + s; log.append(l).append('\n'); if (log.length() > 3000) log.delete(0, 1000); logv.setText(l + "\n" + logv.getText().toString().split("\n", 6)[0]); }

    private void draw() {
        StringBuilder sb = new StringBuilder(); for (String f : finals) sb.append(f).append(' '); sb.append(partial);
        if (mode == 6) { txt.setText(readingSpan(sb.toString())); txt.setMovementMethod(LinkMovementMethod.getInstance()); txt.setHighlightColor(Color.TRANSPARENT); }
        else txt.setText(sb.length() == 0 ? "اختر نمطاً وتكلّم…" : sb.toString());
        String all = sb.toString().trim(); now.setText(on ? (all.isEmpty() ? "يستمع… تكلّم" : (all.length() > 70 ? "…" + all.substring(all.length() - 70) : all)) : "متوقف");
        sv.post(() -> sv.fullScroll(View.FOCUS_DOWN));
        stat.setText("نمط " + mode + " · " + (on ? "يستمع" : "متوقف") + " · جلسات " + sessions + " · نتائج " + results + " · أخطاء " + errors + " [" + errCodes + "] · زمن ميت " + (deadTotal / 1000.0) + "s · أطول فجوة " + (maxGap / 1000.0) + "s");
    }

    private void go(int m) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1); return; }
        stopAll(false);
        mode = m; on = true; sessions = errors = results = 0; deadTotal = maxGap = 0; errCodes.setLength(0); log.setLength(0); t0 = System.currentTimeMillis(); endAt = t0; finals.clear(); partial = ""; tl.setLength(0); pcmAll.reset();
        if (m == 3 && !(Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this))) { lg("on-device غير متاح"); on = false; stat.setText("نمط 3 غير متاح على هذا الجهاز"); return; }
        paused = false; spell.setVisibility(View.GONE); st = new int[0];
        if (m == 2 && Build.VERSION.SDK_INT < 33) { lg("segmented يحتاج 13+"); on = false; stat.setText("نمط 2 يحتاج أندرويد 13"); return; }
        if (m == 5) { if (Build.VERSION.SDK_INT < 33) { on = false; stat.setText("نمط 5 يحتاج أندرويد 13"); return; } startMic(); }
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
                while (micOn) { int n = a.read(buf, 0, buf.length); if (n <= 0) continue; byte[] b = new byte[n * 2]; for (int k = 0; k < n; k++) { b[2 * k] = (byte) (buf[k] & 0xff); b[2 * k + 1] = (byte) ((buf[k] >> 8) & 0xff); } q.offer(b); if (pcmAll.size() < 16000 * 2 * 90) synchronized (pcmAll) { pcmAll.write(b, 0, b.length); } }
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
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-SA");
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60000L);
            if (mode == 2 && Build.VERSION.SDK_INT >= 33) i.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, true);
            if (mode == 5 && Build.VERSION.SDK_INT >= 33) {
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
        public void onPartialResults(Bundle r) { ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty()) { partial = a.get(0); results++; tl.append((System.currentTimeMillis() - t0) / 100).append(':').append(partial.split("\\s+").length).append(' '); draw(); } }
        public void onEvent(int t, Bundle p) {}
        public void onSegmentResults(Bundle r) { ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty()) { finals.add(a.get(0)); partial = ""; } results++; lg("segment"); draw(); }
        public void onEndOfSegmentedSession() { lg("seg-end"); sessionEnded("segend"); }
    }

    private static String strip(String w) { return w.length() > 3 && w.startsWith("ال") ? w.substring(2) : w; }
    private static int lev(String a, String b) { int[] p = new int[b.length() + 1], c = new int[b.length() + 1]; for (int j = 0; j <= b.length(); j++) p[j] = j; for (int i = 1; i <= a.length(); i++) { c[0] = i; for (int j = 1; j <= b.length(); j++) c[j] = Math.min(Math.min(c[j - 1], p[j]) + 1, p[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1)); int[] t = p; p = c; c = t; } return p[b.length()]; }
    private static double subCost(String a, String b) { if (a.equals(b)) return 0; String x = strip(a), y = strip(b); if (x.equals(y)) return 0.2; int d = lev(x, y); return d <= Math.max(1, Math.min(x.length(), y.length()) / 4) ? 0.3 : 1.0; }

    /** المرحلة 2: محاذاة الكلمات المسموعة مع القطعة. 0 لم يُقرأ بعد، 1 صحيحة (أخضر)، 2 مشكوك (رصاصي)، 3 خطأ مؤكد (أحمر). */
    private int[] align() {
        String[] r = norm(REF), hw = norm(fullText()); int n = r.length, m = hw.length;
        StringBuilder fs = new StringBuilder(); for (String f : finals) fs.append(f).append(' ');
        int fc = norm(fs.toString()).length;
        double[][] D = new double[n + 1][m + 1]; for (int j = 1; j <= m; j++) D[0][j] = 0.3 * j; for (int i = 1; i <= n; i++) D[i][0] = i;
        for (int i = 1; i <= n; i++) for (int j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + subCost(r[i - 1], hw[j - 1]), Math.min(D[i - 1][j] + 1, D[i][j - 1] + 0.6));
        int bi = 0, bj = m; double best = 1e9; for (int i = 0; i <= n; i++) for (int j = 0; j <= m; j++) { double c = D[i][j] + 0.3 * (m - j); if (c < best - 1e-9) { best = c; bi = i; bj = j; } }
        int[] out = new int[n]; int i = bi, j = bj;
        while (i > 0) {
            if (j > 0 && Math.abs(D[i][j] - (D[i - 1][j - 1] + subCost(r[i - 1], hw[j - 1]))) < 1e-9) { double c = subCost(r[i - 1], hw[j - 1]); out[i - 1] = c == 0 ? 1 : (c < 1 || j > fc ? 2 : 3); i--; j--; }
            else if (j == 0 || Math.abs(D[i][j] - (D[i - 1][j] + 1)) < 1e-9) { out[i - 1] = 2; i--; }
            else j--;
        }
        for (int k = 0; k < n; k++) if (out[k] == 3 && !(k > 0 && out[k - 1] == 1 && k < n - 1 && out[k + 1] == 1)) out[k] = 2;
        return out;
    }

    private SpannableStringBuilder readingSpan(String heard) {
        st = align(); String[] w = DISP.split(" "); SpannableStringBuilder sb = new SpannableStringBuilder();
        for (int k = 0; k < w.length; k++) {
            final int kk = k; int a = sb.length(); sb.append(w[k]);
            final int col = k >= st.length ? Color.parseColor("#1d2a22") : (st[k] == 1 ? Color.parseColor("#1f7a4d") : st[k] == 2 ? Color.parseColor("#8a8f8c") : st[k] == 3 ? Color.parseColor("#d42b2b") : Color.parseColor("#1d2a22"));
            sb.setSpan(new ClickableSpan() { public void onClick(View v) { spell(kk); } public void updateDrawState(TextPaint t) { t.setColor(col); t.setUnderlineText(false); } }, a, sb.length(), 0);
            if (k < st.length && (st[k] == 2 || st[k] == 3)) sb.setSpan(new StyleSpan(android.graphics.Typeface.BOLD), a, sb.length(), 0);
            sb.append("  ");
        }
        sb.append("\n\n"); int a = sb.length(); sb.append(heard.trim()); sb.setSpan(new RelativeSizeSpan(0.6f), a, sb.length(), 0); sb.setSpan(new ForegroundColorSpan(Color.parseColor("#8a8f8c")), a, sb.length(), 0);
        return sb;
    }

    /** المرحلة 3: التهجئة — حرفاً حرفاً بالحركات، بصوت المحرك، ثم الكلمة كاملة. يوقف الاستماع أثناءها ثم يستأنف. */
    private void spell(int k) {
        if (mode != 6 || !on || paused) return;
        final String word = DISP.split(" ")[k]; final List<String> u = new ArrayList<>();
        for (int c = 0; c < word.length(); c++) { char ch = word.charAt(c); if (ch == 'ـ') continue; boolean mark = (ch >= 0x064B && ch <= 0x0652) || ch == 0x0670; if (mark && !u.isEmpty()) u.set(u.size() - 1, u.get(u.size() - 1) + ch); else u.add(String.valueOf(ch)); }
        paused = true; spellFor = k; if (partial.length() > 0) { finals.add(partial); partial = ""; }
        sid++; if (sr != null) { try { sr.destroy(); } catch (Exception ignored) {} sr = null; }
        spell.setVisibility(View.VISIBLE); lg("spell " + word);
        final int[] idx = {0};
        Runnable step = new Runnable() { public void run() {
            if (!paused) return;
            if (idx[0] < u.size()) { SpannableStringBuilder b = new SpannableStringBuilder(); for (int q2 = 0; q2 < u.size(); q2++) { int a = b.length(); b.append(u.get(q2)); if (q2 == idx[0]) { b.setSpan(new ForegroundColorSpan(Color.parseColor("#d42b2b")), a, b.length(), 0); b.setSpan(new RelativeSizeSpan(1.4f), a, b.length(), 0); } b.append(q2 < u.size() - 1 ? " - " : ""); } spell.setText(b); try { tts.speak(u.get(idx[0]), TextToSpeech.QUEUE_FLUSH, null, "u"); } catch (Exception ignored) {} idx[0]++; h.postDelayed(this, 900); }
            else if (idx[0] == u.size()) { spell.setText(word); try { tts.speak(word, TextToSpeech.QUEUE_FLUSH, null, "w"); } catch (Exception ignored) {} idx[0]++; h.postDelayed(this, 1800); }
            else { paused = false; spellFor = -1; spell.setVisibility(View.GONE); startSession(); }
        } };
        h.post(step);
    }

    private String fullText() { StringBuilder sb = new StringBuilder(); for (String f : finals) sb.append(f).append(' '); sb.append(partial); return sb.toString().trim(); }
    private static String[] norm(String t) { String x = t.replaceAll("[\\u064B-\\u065F\\u0640]", "").replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه').replaceAll("[^\\p{L}\\s]", " ").trim(); return x.isEmpty() ? new String[0] : x.split("\\s+"); }
    private static int lcs(String[] a, String[] b) { int[][] d = new int[a.length + 1][b.length + 1]; for (int i = 1; i <= a.length; i++) for (int j = 1; j <= b.length; j++) d[i][j] = a[i - 1].equals(b[j - 1]) ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; }

    private void stopAll(boolean send) {
        boolean was = on; on = false; micOn = false; sid++; paused = false; spell.setVisibility(View.GONE);
        if (sr != null) { try { sr.stopListening(); sr.destroy(); } catch (Exception ignored) {} sr = null; }
        if (was && send) {
            long secs = (System.currentTimeMillis() - t0) / 1000;
            String full = fullText(); String[] hw = norm(full), rw = norm(REF); int hit = lcs(rw, hw);
            send("m" + mode + (mode >= 10 ? svcs.get(mode - 10).getPackageName().replace("com.google.android.", "g.").replace("com.samsung.android.", "s.") : "") + " " + Build.MODEL + " a" + Build.VERSION.SDK_INT + " " + secs + "s S" + sessions + " E" + errors + "[" + errCodes + "] dead" + (deadTotal / 1000) + "s max" + (maxGap / 1000.0) + "s G" + cnt(1) + "Y" + cnt(2) + "R" + cnt(3) + " w" + hw.length + " hit" + hit + "/" + rw.length);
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
