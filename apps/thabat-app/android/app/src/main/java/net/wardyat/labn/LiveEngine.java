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
    // نسخة المحرك القديمة المستقرة (v35): المقاطعة بالصوت ملغاة، وهذه الدوال للتوافق فقط
    public void setBarge(boolean on, Runnable cb) {}
    public String stats() { return "المحرك القديم المستقر"; }
    public boolean isOn() { return on; }
    // ذاكرة آخر 12ث من الصوت: عند علوق المتعرّف نُعيد تغذية ما قيل منذ آخر نص جديد للجلسة الجديدة فلا يضيع الكلام
    private final java.util.ArrayDeque<Object[]> hist = new java.util.ArrayDeque<>(); private volatile long lastNewTextAt = 0, startAt = 0;
    public static int testFlags = 0;   // اختبار فقط: 8 = محاكاة علوق 5ث بعد 20ث (يبتلع المتعرّف الصوت)، 16 = بلا إعادة تغذية
    private void replay() {
        long now = System.currentTimeMillis(), from = Math.max(lastNewTextAt - 500, now - 12000); int n = 0;
        synchronized (hist) { q.clear(); for (Object[] e : hist) if ((Long) e[0] >= from) { q.offer((byte[]) e[1]); n++; } }
        lg("replay chunks=" + n);
    }
    private volatile long sessStart = 0;
    private volatile long speechAcc = 0;   // ملي ثانية من كلام عالٍ بلا أي نص جديد؛ إن بلغت 3500 أعدنا الجلسة (المتعرّف علق)
    public volatile long lastLoudAt = 0;
    public volatile double level = 0; public volatile long lastMicAt = 0; private volatile java.io.OutputStream recOut; private volatile long recBytes = 0; private java.io.File recFile;
    /** تسجيل صوت الميكروفون الخام (WAV 16kHz) لاختبارات المالك. */
    public synchronized boolean startRec(java.io.File f) { try { stopRec(); recFile = f; java.io.FileOutputStream o = new java.io.FileOutputStream(f); o.write(new byte[44]); recBytes = 0; recOut = o; return true; } catch (Exception e) { return false; } }
    public synchronized java.io.File stopRec() {
        java.io.OutputStream o = recOut; recOut = null; if (o == null) return null;
        try { o.close(); java.io.RandomAccessFile r = new java.io.RandomAccessFile(recFile, "rw"); long d = recBytes; java.nio.ByteBuffer bb = java.nio.ByteBuffer.allocate(44).order(java.nio.ByteOrder.LITTLE_ENDIAN);
            bb.put("RIFF".getBytes()).putInt((int) (36 + d)).put("WAVEfmt ".getBytes()).putInt(16).putShort((short) 1).putShort((short) 1).putInt(RATE).putInt(RATE * 2).putShort((short) 2).putShort((short) 16).put("data".getBytes()).putInt((int) d); r.seek(0); r.write(bb.array()); r.close(); } catch (Exception ignored) {}
        return recFile;
    }
    public boolean isRec() { return recOut != null; }
    private void lg(String s) { cb.onLog(s); }

    public void start(String language) {
        stop();
        lang = language == null || language.isEmpty() ? "ar-SA" : language;
        finals.clear(); partial = ""; lastEmit = ""; sessions = errors = 0; muted = false; on = true; startAt = lastNewTextAt = System.currentTimeMillis(); synchronized (hist) { hist.clear(); }
        if (!SpeechRecognizer.isRecognitionAvailable(ctx)) { cb.onError("no-recognizer"); on = false; return; }
        lg("بدء " + lang + (Build.VERSION.SDK_INT >= 33 ? " متصل" : " حلقة"));
        if (Build.VERSION.SDK_INT >= 33) startMic();
        h.post(this::startSession);
    }
    public void stop() {
        boolean was = on; on = false; micOn = false; sid++;
        final SpeechRecognizer s = sr; sr = null;
        if (s != null) h.post(() -> { try { s.cancel(); } catch (Exception ignored) {} try { s.destroy(); } catch (Exception ignored) {} });
        if (was) lg("إيقاف");
    }
    public void mute(boolean m) { muted = m; }

    private void startMic() {
        q.clear(); micOn = true;
        new Thread(() -> {
            AudioRecord a = null;
            try {
                int mb = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                a = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(mb, 32000) * 2);
                a.startRecording(); short[] buf = new short[1600];
                while (micOn) {
                    int n = a.read(buf, 0, buf.length); if (n <= 0) continue;
                    byte[] b = new byte[n * 2], raw = new byte[n * 2]; double sq = 0;
                    for (int k = 0; k < n; k++) { raw[2 * k] = (byte) (buf[k] & 0xff); raw[2 * k + 1] = (byte) ((buf[k] >> 8) & 0xff); sq += (double) buf[k] * buf[k]; }
                    level = Math.sqrt(sq / n); lastMicAt = System.currentTimeMillis(); if (level > 1200 && !muted) lastLoudAt = lastMicAt;
                    if (!muted && on) { if (level > 1200) speechAcc += n * 1000L / RATE; if ((testFlags & 256) != 0 && sessStart > 0 && System.currentTimeMillis() - sessStart > 8000) { sessStart = 0; h.post(() -> { if (!on) return; lg("chunk-restart sessions=" + sessions); try { final SpeechRecognizer x = sr; if (x != null) x.cancel(); } catch (Exception ignored) {} sessionEnded(); }); }
                        
                        if (speechAcc >= ((testFlags & 64) != 0 ? 1500 : 3500) && (testFlags & 32) == 0) { speechAcc = 0; h.post(() -> { if (!on) return; lg("stall-restart sessions=" + sessions + " errors=" + errors); try { final SpeechRecognizer x = sr; if (x != null) x.cancel(); } catch (Exception ignored) {} sessionEnded(); }); } }
                    java.io.OutputStream ro = recOut; if (ro != null) { try { ro.write(raw); recBytes += raw.length; } catch (Exception ignored) {} }
                    if (!muted) System.arraycopy(raw, 0, b, 0, raw.length);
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
            if ((testFlags & 128) != 0) {   // تجربة: جلسات قصيرة تنتهي بوقفة قصيرة
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 800L);
            } else {
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 20000L);
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60000L);
            }
            sessStart = System.currentTimeMillis();
            if (Build.VERSION.SDK_INT >= 33) {
                final ParcelFileDescriptor[] pp = ParcelFileDescriptor.createPipe(); final int my = ++sid;
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pp[0]);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE);
                new Thread(() -> {
                    try (OutputStream o = new ParcelFileDescriptor.AutoCloseOutputStream(pp[1])) {
                        while (sid == my && on) { byte[] b = q.poll(100, TimeUnit.MILLISECONDS); if (b != null) { long el = System.currentTimeMillis() - startAt; if ((testFlags & 8) != 0 && el > 20000 && el < 28000) continue; o.write(b); } }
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
        String t = sb.toString().trim(); if (t.isEmpty() || t.equals(lastEmit)) return; lastEmit = t; speechAcc = 0; lastNewTextAt = System.currentTimeMillis();
        cb.onLog("heard f" + finals.size() + " " + t); cb.onText(t, Main.norm(fs.toString()).length);
    }
    private class L implements RecognitionListener {
        public void onReadyForSpeech(Bundle p) {} public void onBeginningOfSpeech() {} public void onRmsChanged(float v) {} public void onBufferReceived(byte[] b) {} public void onEndOfSpeech() {} public void onEvent(int t, Bundle p) {}
        public void onError(int e) { errors++; cb.onLog("sr-error " + e); if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { cb.onError("not-allowed"); stop(); return; } sessionEnded(); }
        public void onResults(Bundle r) { ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty()) { commitIfNewUtterance(a.get(0)); partial = a.get(0); } emit(); sessionEnded(); }
        public void onPartialResults(Bundle r) { ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (a != null && !a.isEmpty() && !a.get(0).trim().isEmpty()) { commitIfNewUtterance(a.get(0)); partial = a.get(0); emit(); } }
    }
}
