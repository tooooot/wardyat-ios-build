package net.wardyat.dalleni;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.util.DisplayMetrics;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/**
 * تسجيل شاشة برضا حقيقي: start() يفتح نافذة أندرويد نفسها «بدء التسجيل أو البث؟» التي لا يملك التطبيق
 * التحكم بها ولا يستطيع تجاوزها أو إخفاءها؛ الرفض يعيد declined بلا أي تسجيل. الإشعار الدائم طوال التسجيل
 * (ScreenRecService) شرط إضافي من النظام لا نملك إزالته. يُستعمل فقط حين يضغط المستخدم الزر صراحة في «الإعدادات».
 */
@CapacitorPlugin(name = "ScreenRecord")
public class ScreenRecordPlugin extends Plugin {
  private MediaProjection projection;
  private VirtualDisplay display;
  private MediaRecorder recorder;
  private File outFile;

  @PluginMethod
  public void start(PluginCall call) {
    if (recorder != null) { call.reject("already-recording"); return; }
    MediaProjectionManager mgr = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
    saveCall(call);
    startActivityForResult(call, mgr.createScreenCaptureIntent(), "onCaptureResult");
  }

  @ActivityCallback
  private void onCaptureResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) { call.reject("declined"); return; }
    try {
      Intent svc = new Intent(getContext(), ScreenRecService.class);
      if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(svc); else getContext().startService(svc);

      MediaProjectionManager mgr = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
      projection = mgr.getMediaProjection(result.getResultCode(), result.getData());
      DisplayMetrics dm = getContext().getResources().getDisplayMetrics();
      int w = even(dm.widthPixels), h = even(dm.heightPixels), density = dm.densityDpi;

      outFile = new File(getContext().getCacheDir(), "screenrec_" + System.currentTimeMillis() + ".mp4");
      recorder = new MediaRecorder();
      recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
      recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
      recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
      recorder.setVideoSize(w, h);
      recorder.setVideoFrameRate(10);
      recorder.setVideoEncodingBitRate(2_500_000);
      recorder.setOutputFile(outFile.getAbsolutePath());
      recorder.prepare();

      display = projection.createVirtualDisplay("dalleni-rec", w, h, density,
          DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, recorder.getSurface(), null, null);
      recorder.start();
      call.resolve();
    } catch (Exception e) {
      cleanup();
      call.reject(e.getMessage() == null ? "start-failed" : e.getMessage());
    }
  }

  /** يوقف التسجيل ويرفعه مباشرة من الجهاز إلى الخادم (بلا تمرير بايتات ضخمة عبر الجسر)، ثم يحذف الملف المحلي دائماً. */
  @PluginMethod
  public void stop(final PluginCall call) {
    if (recorder == null || outFile == null) { call.reject("not-recording"); return; }
    try { recorder.stop(); } catch (Exception ignored) {}
    try { recorder.release(); } catch (Exception ignored) {}
    recorder = null;
    if (display != null) { display.release(); display = null; }
    if (projection != null) { projection.stop(); projection = null; }
    try { getContext().stopService(new Intent(getContext(), ScreenRecService.class)); } catch (Exception ignored) {}
    final File f = outFile; outFile = null;
    final String url = call.getString("url", "");
    final String token = call.getString("token", "");
    new Thread(() -> {
      long size = f.length();
      boolean ok = false; String err = "";
      if (!url.isEmpty() && size > 0) {
        try {
          java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
          c.setDoOutput(true); c.setRequestMethod("POST"); c.setConnectTimeout(15000); c.setReadTimeout(60000);
          c.setFixedLengthStreamingMode(size);
          c.setRequestProperty("Content-Type", "video/mp4");
          if (!token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
          try (java.io.OutputStream os = c.getOutputStream(); java.io.FileInputStream is = new java.io.FileInputStream(f)) {
            byte[] buf = new byte[65536]; int n;
            while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
          }
          ok = c.getResponseCode() / 100 == 2;
          if (!ok) err = "http-" + c.getResponseCode();
          c.disconnect();
        } catch (Exception e) { err = e.getMessage() == null ? "upload-failed" : e.getMessage(); }
      } else err = "no-url-or-empty";
      //noinspection ResultOfMethodCallIgnored
      f.delete();
      final boolean fok = ok; final String ferr = err; final long fsize = size;
      getActivity().runOnUiThread(() -> {
        JSObject r = new JSObject();
        r.put("ok", fok); r.put("size", fsize); if (!fok) r.put("error", ferr);
        call.resolve(r);
      });
    }).start();
  }

  private void cleanup() {
    try { if (recorder != null) recorder.release(); } catch (Exception ignored) {}
    recorder = null;
    if (display != null) { display.release(); display = null; }
    if (projection != null) { projection.stop(); projection = null; }
    try { getContext().stopService(new Intent(getContext(), ScreenRecService.class)); } catch (Exception ignored) {}
  }

  private static int even(int v) { return v % 2 == 0 ? v : v - 1; }
}
