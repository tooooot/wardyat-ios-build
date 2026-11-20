package net.wardyat.labn;

import android.content.Context;
import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import java.io.OutputStream;
import java.util.ArrayList;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/** محرك التفريغ المتصل (النمط 6 المعتمد): الميكروفون لنا وجلسة واحدة عبر أنبوب (أندرويد 13+). يُستعمل في شاشة التلاوة. */
public class LiveEngine {
    public interface Cb { void onText(String text, int finalsWords); void onLog(String line); void onError(String why); }
    private static final int RATE = 16000;
    private final Context ctx; private final Cb cb;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final LinkedBlockingQueue<byte[]> q = new LinkedBlockingQueue<>(400);
    private final ArrayList<String> finals = new ArrayList<>();
    private String partial = "", lang = "ar-SA", lastEmit = "";
    private long lastPartialAt = 0;
    private volatile boolean on = false, micOn = false, muted = false;
    private volatile int sid = 0;
    private SpeechRecognizer sr;
    public int sessions = 0, errors = 0;

    public LiveEngine(Context c, Cb cb) { this.ctx = c; this.cb = cb; }
    public boolean isOn() { return on; }
    // مراقب التعليق: لو سكت المتعرّف تماماً (لا ردود ولا مستوى صوت) أكثر من 12ث ونحن غير مكتومين، نعيد الجلسة بدل أن يظل الاستماع ميتاً.
    private volatile long lastEvt = System.currentTimeMillis();
    public String stats() { return "جلسات " + sessions + " · أخطاء " + errors + " · " + (muted ? "مكتوم" : "مفتوح") + " · آخر نشاط قبل " + ((System.currentTimeMillis() - lastEvt) / 1000) + "ث · " + (on ? "يعمل" : "متوقف"); }
    private void evt() { lastEvt = System.currentTimeMillis(); }
    private final Runnable wd = new Runnable() { public void run() {
        if (!on) return;
        if (!muted && System.currentTimeMillis() - lastEvt > 12000) { lg("watchdog restart sessions=" + sessions + " errors=" + errors); lastEvt = System.currentTimeMillis(); try { final SpeechRecognizer s = sr; if (s != null) s.cancel(); } catch (Exception ignored) {} sessionEnded(); }
        h.postDelayed(this, 4000);
    } };
    private void lg(String s) { cb.onLog(s); }

    public void start(String language) {
        stop();
        lang = language == null || language.isEmpty() ? "ar-SA" : language;
        finals.clear(); partial = ""; lastEmit = ""; sessions = errors = 0; muted = false; on = true;
        if (!SpeechRecognizer.isRecognitionAvailable(ctx)) { cb.onError("no-recognizer"); on = false; return; }
        lg("بدء " + lang + (Build.VERSION.SDK_INT >= 33 ? " متصل" : " حلقة"));
        if (Build.VERSION.SDK_INT >= 33) startMic();
        lastEvt = System.currentTimeMillis(); h.removeCallbacks(wd); h.postDelayed(wd, 4000);
        h.post(this::startSession);
    }
    public void stop() {
        boolean was = on; on = false; micOn = false; sid++;
        final SpeechRecognizer s = sr; sr = null;
        if (s != null) h.post(() -> { try { s.cancel(); } catch (Exception ignored) {} try { s.destroy(); } catch (Exception ignored) {} });
        if (was) lg("إيقاف");
    }
    public void mute(boolean m) { if (!m) evt(); if (m && !muted) { mutedSince = System.currentTimeMillis(); leakBase = 0; hot = 0; } muted = m; }
    // مقاطعة صوتية: أثناء كتم الميكروفون لتشغيل مقطع نرصد ارتفاع صوت القارئ فوق تسرّب السماعة، فنفكّ الكتم ونعيد آخر لحظات صوته إلى المتعرّف.
    private volatile boolean bargeOn = false; private volatile Runnable bargeCb; private volatile long mutedSince = 0; private double leakBase = 0; private int hot = 0;
    private final java.util.ArrayDeque<byte[]> ring = new java.util.ArrayDeque<>();
    public void setBarge(boolean on, Runnable cb) { bargeOn = on; bargeCb = cb; }

    private void startMic() {
        q.clear(); micOn = true;
        new Thread(() -> {
            AudioRecord a = null;
            try {
                int mb = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                a = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(mb, 32000) * 2);
                try { if (android.media.audiofx.AcousticEchoCanceler.isAvailable()) { android.media.audiofx.AcousticEchoCanceler e1 = android.media.audiofx.AcousticEchoCanceler.create(a.getAudioSessionId()); if (e1 != null) e1.setEnabled(true); } if (android.media.audiofx.NoiseSuppressor.isAvailable()) { android.media.audiofx.NoiseSuppressor n1 = android.media.audiofx.NoiseSuppressor.create(a.getAudioSessionId()); if (n1 != null) n1.setEnabled(true); } } catch (Throwable ignored) {}
                a.startRecording(); short[] buf = new short[1600];
                while (micOn) {
                    int n = a.read(buf, 0, buf.length); if (n <= 0) continue;
                    byte[] b = new byte[n * 2], raw = new byte[n * 2];
                    for (int k = 0; k < n; k++) { raw[2 * k] = (byte) (buf[k] & 0xff); raw[2 * k + 1] = (byte) ((buf[k] >> 8) & 0xff); }
                    if (muted && bargeOn) {
                        double sum = 0; for (int k = 0; k < n; k++) sum += (double) buf[k] * buf[k]; double rms = Math.sqrt(sum / n);
                        ring.addLast(raw); while (ring.size() > 3) ring.pollFirst();
                        if (System.currentTimeMillis() - mutedSince < 1500) leakBase = Math.max(leakBase, rms);   // تسرّب السماعة في بداية المقطع
                        else if (rms > Math.max(2600, leakBase * 2.5)) hot++; else { hot = 0; leakBase = Math.max(leakBase * 0.995, rms); }
                        if (hot >= 4) { hot = 0; muted = false; for (byte[] r : ring) q.offer(r); ring.clear(); final Runnable bc = bargeCb; lg("مقاطعة صوتية rms=" + (int) rms); if (bc != null) h.post(bc); continue; }
                    } else ring.clear();
                    if (!muted) b = raw;
                    q.offer(b);
                }
            } catch (Throwable e) { final String m = "mic:" + e.getClass().getSimpleName(); h.post(() -> cb.onError(m)); }
            finally { try { if (a != null) { a.stop(); a.release(); } } catch (Exception ignored) {} }
        }).start();
    }

    private void startSession() {
        if (!on) return;
        try {
            if (sr != null) { try { sr.destroy(); } catch (Exception ignored) {} }
            sr = SpeechRecognizer.createSpeechRecognizer(ctx);
            sr.setRecognitionListener(new L());
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60000L);
            if (Build.VERSION.SDK_INT >= 33) {
                final ParcelFileDescriptor[] pp = ParcelFileDescriptor.createPipe(); final int my = ++sid;
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pp[0]);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE);
                new Thread(() -> {
                    try (OutputStream o = new ParcelFileDescriptor.AutoCloseOutputStream(pp[1])) {
                        while (sid == my && on) { byte[] b = q.poll(100, TimeUnit.MILLISECONDS); if (b != null) o.write(b); }
                    } catch (Exception ignored) {}
                }).start();
            }
            sessions++; sr.startListening(i);
        } catch (Throwable e) {
            errors++;
            if (errors > 8) { cb.onError("start:" + e.getClass().getSimpleName()); stop(); return; }
            h.postDelayed(this::startSession, 500);
        }
    }
    private void sessionEnded() { if (partial.length() > 0) { finals.add(partial); partial = ""; } sid++; if (on) h.postDelayed(this::startSession, 50); }
    private void commitIfNewUtterance(String nw) {
        long now = System.currentTimeMillis();
        String[] pw = partial.trim().isEmpty() ? new String[0] : partial.trim().split("\\s+"), nn = nw.trim().split("\\s+");
        boolean restart = pw.length > 0 && (nn.length + 1 < pw.length || (now - lastPartialAt > 2500 && !nn[0].equals(pw[0])));
        if (restart) { finals.add(partial); partial = ""; }
        lastPartialAt = now;
    }
    private void emit() {
        StringBuilder sb = new StringBuilder(), fs = new StringBuilder();
        for (String f : finals) { sb.append(f).append(' '); fs.append(f).append(' '); }
        sb.append(partial);
        String t = sb.toString().trim(); if (t.isEmpty() || t.equals(lastEmit)) return; lastEmit = t;
        cb.onText(t, Main.norm(fs.toString()).length);
    }
    private class L implements RecognitionListener {
        public void onReadyForSpeech(Bundle p) { evt(); } public void onBeginningOfSpeech() { evt(); } public void onRmsChanged(float v) { evt(); } public void onBufferReceived(byte[] b) {} public void onEndOfSpeech() {} public void onEvent(int t, Bundle p) {}
        public void onError(int e) { errors++; evt(); lg("err " + e + " #" + errors); if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { cb.onError("not-allowed"); stop(); return; } sessionEnded(); }
        public void onResults(Bundle r) { evt(); ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty()) { commitIfNewUtterance(a.get(0)); partial = a.get(0); } emit(); sessionEnded(); }
        public void onPartialResults(Bundle r) { evt(); ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty() && !a.get(0).trim().isEmpty()) { commitIfNewUtterance(a.get(0)); partial = a.get(0); emit(); } }
    }
}
