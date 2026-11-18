package net.wardyat.thabat;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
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

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * تفريغ متصل موحّد (أندرويد): التطبيق يملك الميكروفون ويمرّر الصوت لجلسة SpeechRecognizer واحدة عبر أنبوب
 * (أندرويد 13+) فلا تنقطع عند الصمت. على الإصدارات الأقدم: حلقة إعادة سريعة. النص يصل تراكمياً عبر الحدث sttText.
 * المصدر: مختبر labn (النمط 6) المعتمد بتجربة الجهاز الحقيقي.
 */
@CapacitorPlugin(name = "LiveStt", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mic") })
public class LiveSttPlugin extends Plugin {
    private static final int RATE = 16000;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final LinkedBlockingQueue<byte[]> q = new LinkedBlockingQueue<>(400);
    private final java.io.ByteArrayOutputStream pcmAll = new java.io.ByteArrayOutputStream();
    private final ArrayList<String> finals = new ArrayList<>();
    private String partial = "";
    private long lastPartialAt = 0;
    private volatile boolean on = false, micOn = false, muted = false;
    private volatile int sid = 0;
    private SpeechRecognizer sr;
    private String lang = "ar-SA";
    private String lastEmit = "";
    private int sessions = 0, errors = 0, fatal = 0;

    @PluginMethod
    public void status(PluginCall call) {
        JSObject o = new JSObject();
        o.put("ready", SpeechRecognizer.isRecognitionAvailable(getContext()));
        o.put("continuous", Build.VERSION.SDK_INT >= 33);
        o.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(o);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("mic", call, "micCallback");
            return;
        }
        doStart(call);
    }

    @PermissionCallback
    private void micCallback(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) doStart(call); else call.reject("not-allowed");
    }

    private void doStart(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) { call.reject("no-recognizer"); return; }
        stopInternal();
        lang = call.getString("lang", "ar-SA");
        finals.clear(); partial = ""; lastEmit = ""; sessions = errors = fatal = 0; muted = false;
        synchronized (pcmAll) { pcmAll.reset(); }
        on = true;
        if (Build.VERSION.SDK_INT >= 33) startMic();
        h.post(this::startSession);
        JSObject o = new JSObject(); o.put("continuous", Build.VERSION.SDK_INT >= 33);
        call.resolve(o);
    }

    /** أثناء تشغيل مقطع صوتي من التطبيق نكتم الميكروفون (أصفار) كي لا يسمع المحرك صوتنا. */
    @PluginMethod
    public void mute(PluginCall call) { muted = Boolean.TRUE.equals(call.getBoolean("on", true)); call.resolve(); }

    @PluginMethod
    public void stop(PluginCall call) { stopInternal(); call.resolve(); }

    private void stopInternal() {
        boolean was = on;
        on = false; micOn = false; sid++;
        final SpeechRecognizer s = sr; sr = null;
        if (s != null) h.post(() -> { try { s.cancel(); } catch (Exception ignored) {} try { s.destroy(); } catch (Exception ignored) {} });
        if (was) {
            try {
                synchronized (pcmAll) { if (pcmAll.size() > 0) try (FileOutputStream fo = new FileOutputStream(new File(getContext().getCacheDir(), "vlast.pcm"))) { pcmAll.writeTo(fo); } }
            } catch (Exception ignored) {}
            notifyListeners("sttEnded", new JSObject());
        }
    }

    @PluginMethod
    public void audio(PluginCall call) {
        JSObject o = new JSObject(); String b64 = "";
        try {
            File f = new File(getContext().getCacheDir(), "vlast.pcm");
            if (f.exists()) {
                byte[] b = new byte[(int) f.length()];
                try (FileInputStream in = new FileInputStream(f)) { int off = 0, n; while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n; }
                b64 = android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP);
            }
        } catch (Exception ignored) {}
        o.put("b64", b64); call.resolve(o);
    }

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
                    byte[] b = new byte[n * 2];
                    if (!muted) for (int k = 0; k < n; k++) { b[2 * k] = (byte) (buf[k] & 0xff); b[2 * k + 1] = (byte) ((buf[k] >> 8) & 0xff); }
                    q.offer(b);
                    synchronized (pcmAll) { if (pcmAll.size() < RATE * 2 * 75) pcmAll.write(b, 0, b.length); }
                }
            } catch (Throwable e) { fail("mic:" + e.getClass().getSimpleName()); }
            finally { try { if (a != null) { a.stop(); a.release(); } } catch (Exception ignored) {} }
        }).start();
    }

    private void fail(String why) {
        if (!on) return;
        JSObject o = new JSObject(); o.put("error", why); notifyListeners("sttError", o);
    }

    private void startSession() {
        if (!on) return;
        try {
            if (sr != null) { try { sr.destroy(); } catch (Exception ignored) {} }
            sr = SpeechRecognizer.createSpeechRecognizer(getContext());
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
            if (++fatal > 8) { fail("start:" + e.getClass().getSimpleName()); stopInternal(); return; }
            h.postDelayed(this::startSession, 500);
        }
    }

    private void sessionEnded() {
        if (partial.length() > 0) { finals.add(partial); partial = ""; }
        sid++;
        if (on) h.postDelayed(this::startSession, 50);
    }

    /** داخل الجلسة الواحدة يبدأ المحرك نصاً جديداً بعد كل صمت: نحفظ السابق قبل أن يُستبدل. */
    private void commitIfNewUtterance(String nw) {
        long now = System.currentTimeMillis();
        String[] pw = partial.trim().isEmpty() ? new String[0] : partial.trim().split("\\s+"), nn = nw.trim().split("\\s+");
        boolean restart = pw.length > 0 && (nn.length + 1 < pw.length || (now - lastPartialAt > 2500 && !nn[0].equals(pw[0])));
        if (restart) { finals.add(partial); partial = ""; }
        lastPartialAt = now;
    }

    private void emit() {
        StringBuilder sb = new StringBuilder();
        for (String f : finals) sb.append(f).append(' ');
        sb.append(partial);
        String t = sb.toString().trim();
        if (t.isEmpty() || t.equals(lastEmit)) return;
        lastEmit = t;
        JSObject o = new JSObject(); o.put("text", t); o.put("sessions", sessions);
        notifyListeners("sttText", o);
    }

    private class L implements RecognitionListener {
        public void onReadyForSpeech(Bundle p) {}
        public void onBeginningOfSpeech() {}
        public void onRmsChanged(float v) {}
        public void onBufferReceived(byte[] b) {}
        public void onEndOfSpeech() {}
        public void onEvent(int t, Bundle p) {}
        public void onError(int e) {
            errors++;
            if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { fail("not-allowed"); stopInternal(); return; }
            sessionEnded();
        }
        public void onResults(Bundle r) {
            ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (a != null && !a.isEmpty()) { commitIfNewUtterance(a.get(0)); partial = a.get(0); }
            emit(); sessionEnded();
        }
        public void onPartialResults(Bundle r) {
            ArrayList<String> a = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (a != null && !a.isEmpty() && !a.get(0).trim().isEmpty()) { commitIfNewUtterance(a.get(0)); partial = a.get(0); emit(); }
        }
    }
}
