package net.wardyat.thabat;

import android.Manifest;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;
import org.vosk.LibVosk;
import org.vosk.LogLevel;
import org.vosk.Model;
import org.vosk.Recognizer;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * محرك تعرّف صوتي مستمر على الجهاز (Vosk): نلتقط الميكروفون بأنفسنا بلا انقطاع ونمرّره إلى المحرك،
 * فلا تنتهي الجلسة عند الوقفات كما يفعل SpeechRecognizer في أندرويد. النموذج يُنزَّل مرة واحدة من خادمنا.
 */
@CapacitorPlugin(name = "VoskStt", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mic") })
public class VoskSttPlugin extends Plugin {
    private static final int RATE = 16000;
    private Model model;
    private String modelDirName = "";
    private volatile boolean running = false;
    private Thread worker;
    private volatile boolean preparing = false;

    private File modelsRoot() { return new File(getContext().getFilesDir(), "vosk"); }

    private File findModelDir() {
        File root = modelsRoot();
        File[] ds = root.listFiles();
        if (ds == null) return null;
        for (File d : ds) {
            if (d.isDirectory() && new File(d, "am").exists() && new File(d, "conf").exists() && new File(d, ".ok").exists()) return d;
        }
        return null;
    }

    @PluginMethod
    public void status(PluginCall call) {
        File d = findModelDir();
        JSObject o = new JSObject();
        o.put("ready", d != null);
        o.put("preparing", preparing);
        o.put("name", d == null ? "" : d.getName());
        call.resolve(o);
    }

    /** ينزّل النموذج (zip) ويفكّه. progress: حدث prepareProgress {pct}. */
    @PluginMethod
    public void prepare(final PluginCall call) {
        final String url = call.getString("url", "");
        final String sha = call.getString("sha256", "");
        if (findModelDir() != null) { JSObject o = new JSObject(); o.put("ready", true); call.resolve(o); return; }
        if (preparing) { call.reject("busy"); return; }
        if (url.isEmpty()) { call.reject("no url"); return; }
        preparing = true;
        new Thread(() -> {
            File zip = new File(getContext().getCacheDir(), "vosk-model.zip");
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(20000); c.setReadTimeout(30000);
                int total = c.getContentLength();
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                try (InputStream in = new BufferedInputStream(c.getInputStream()); OutputStream out = new FileOutputStream(zip)) {
                    byte[] buf = new byte[65536]; int n; long got = 0; int lastPct = -1;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n); md.update(buf, 0, n); got += n;
                        int pct = total > 0 ? (int) (got * 100 / total) : 0;
                        if (pct != lastPct && pct % 5 == 0) { lastPct = pct; JSObject p = new JSObject(); p.put("pct", pct); notifyListeners("prepareProgress", p); }
                    }
                }
                if (!sha.isEmpty()) {
                    StringBuilder sb = new StringBuilder();
                    for (byte b : md.digest()) sb.append(String.format("%02x", b));
                    if (!sb.toString().equalsIgnoreCase(sha)) throw new Exception("sha mismatch");
                }
                File root = modelsRoot();
                deleteRec(root); root.mkdirs();
                try (ZipInputStream zin = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)))) {
                    ZipEntry e; byte[] buf = new byte[65536];
                    while ((e = zin.getNextEntry()) != null) {
                        File f = new File(root, e.getName());
                        if (!f.getCanonicalPath().startsWith(root.getCanonicalPath())) throw new Exception("bad zip path");
                        if (e.isDirectory()) { f.mkdirs(); continue; }
                        f.getParentFile().mkdirs();
                        try (OutputStream out = new FileOutputStream(f)) { int n; while ((n = zin.read(buf)) > 0) out.write(buf, 0, n); }
                    }
                }
                File[] ds = root.listFiles();
                if (ds != null) for (File d : ds) if (d.isDirectory()) new File(d, ".ok").createNewFile();
                zip.delete();
                preparing = false;
                JSObject o = new JSObject(); o.put("ready", findModelDir() != null); call.resolve(o);
            } catch (Exception ex) {
                preparing = false;
                try { zip.delete(); } catch (Exception ignored) {}
                call.reject(String.valueOf(ex.getMessage()));
            }
        }).start();
    }

    private void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        File[] ds = f.listFiles();
        if (ds != null) for (File d : ds) deleteRec(d);
        f.delete();
    }

    /** يحمّل النموذج في الخلفية مسبقاً فلا يتأخر بدء الاستماع ولا تضيع أول الكلمات. */
    @PluginMethod
    public void warm(PluginCall call) {
        final File d = findModelDir();
        if (d == null) { call.resolve(); return; }
        new Thread(() -> {
            try {
                synchronized (VoskSttPlugin.this) {
                    if (model == null || !modelDirName.equals(d.getName())) {
                        LibVosk.setLogLevel(LogLevel.WARNINGS);
                        model = new Model(d.getAbsolutePath()); modelDirName = d.getName();
                    }
                }
            } catch (Throwable ignored) {}
        }).start();
        call.resolve();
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

    private void doStart(final PluginCall call) {
        final File d = findModelDir();
        if (d == null) { call.reject("no-model"); return; }
        stopInternal();
        final String grammar = call.getString("grammar", null);
        running = true;
        worker = new Thread(() -> {
            AudioRecord rec = null; Recognizer rc = null;
            java.io.ByteArrayOutputStream pcm = new java.io.ByteArrayOutputStream();
            boolean resolved = false;
            try {
                synchronized (VoskSttPlugin.this) {
                    if (model == null || !modelDirName.equals(d.getName())) {
                        LibVosk.setLogLevel(LogLevel.WARNINGS);
                        model = new Model(d.getAbsolutePath()); modelDirName = d.getName();
                    }
                }
                rc = (grammar != null && grammar.length() > 2) ? new Recognizer(model, RATE, grammar) : new Recognizer(model, RATE);
                int minBuf = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                int bufSize = Math.max(minBuf, RATE * 2 * 2);
                rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize);
                if (rec.getState() != AudioRecord.STATE_INITIALIZED) { call.reject("audio-capture"); running = false; return; }
                rec.startRecording();
                call.resolve(); resolved = true;
                short[] buf = new short[4000];
                StringBuilder acc = new StringBuilder();
                String lastEmit = "";
                while (running) {
                    int n = rec.read(buf, 0, buf.length);
                    if (n <= 0) { if (n < 0) break; continue; }
                    if (pcm.size() < RATE * 2 * 75) { byte[] bb = new byte[n * 2]; for (int i = 0; i < n; i++) { bb[2 * i] = (byte) (buf[i] & 0xff); bb[2 * i + 1] = (byte) ((buf[i] >> 8) & 0xff); } pcm.write(bb, 0, bb.length); }
                    String cur;
                    if (rc.acceptWaveForm(buf, n)) {
                        String t = new JSONObject(rc.getResult()).optString("text", "");
                        if (!t.isEmpty()) { if (acc.length() > 0) acc.append(' '); acc.append(t); }
                        cur = acc.toString();
                    } else {
                        String p = new JSONObject(rc.getPartialResult()).optString("partial", "");
                        cur = p.isEmpty() ? acc.toString() : (acc.length() > 0 ? acc + " " + p : p);
                    }
                    if (!cur.equals(lastEmit)) {
                        lastEmit = cur;
                        JSObject o = new JSObject(); o.put("text", cur);
                        notifyListeners("sttText", o);
                    }
                }
                try {
                    String t = new JSONObject(rc.getFinalResult()).optString("text", "");
                    if (!t.isEmpty()) { if (acc.length() > 0) acc.append(' '); acc.append(t); JSObject o = new JSObject(); o.put("text", acc.toString()); notifyListeners("sttText", o); }
                } catch (Exception ignored) {}
            } catch (Throwable ex) {
                running = false;
                JSObject o = new JSObject(); o.put("error", String.valueOf(ex.getMessage())); notifyListeners("sttError", o);
                if (!resolved) { try { call.reject(String.valueOf(ex.getMessage())); } catch (Exception ignored) {} }
            } finally {
                try { if (rec != null) { rec.stop(); rec.release(); } } catch (Exception ignored) {}
                try { if (rc != null) rc.close(); } catch (Exception ignored) {}
                try { if (pcm.size() > 0) { try (FileOutputStream fo = new FileOutputStream(new File(getContext().getCacheDir(), "vlast.pcm"))) { pcm.writeTo(fo); } } } catch (Exception ignored) {}
                JSObject o = new JSObject(); notifyListeners("sttEnded", o);
            }
        });
        worker.start();
    }

    /** آخر جلسة صوتية (PCM 16kHz) بترميز base64، لتشخيص ما سمعه المحرك فعلاً. */
    @PluginMethod
    public void audio(PluginCall call) {
        JSObject o = new JSObject();
        try {
            File f = new File(getContext().getCacheDir(), "vlast.pcm");
            if (f.exists()) {
                byte[] b = new byte[(int) f.length()];
                try (FileInputStream in = new FileInputStream(f)) { int off = 0, n; while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n; }
                o.put("b64", android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP));
            } else o.put("b64", "");
        } catch (Exception e) { o.put("b64", ""); }
        call.resolve(o);
    }

    private void stopInternal() {
        running = false;
        Thread w = worker;
        if (w != null) { try { w.join(1500); } catch (InterruptedException ignored) {} }
        worker = null;
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopInternal();
        call.resolve();
    }
}
