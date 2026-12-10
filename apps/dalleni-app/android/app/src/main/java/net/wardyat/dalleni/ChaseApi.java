package net.wardyat.dalleni;

import java.io.OutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** ضغطة زر الملاحقة من الإشعار أو الشاشة الكاملة: يكفي رمز الملاحقة (لا جلسة). تعيد رسالة الخادم أو الخطأ. */
final class ChaseApi {
  static final String BASE = "https://moallem.wardyat.net";

  static String act(String token, String action, String arg) {
    HttpURLConnection c = null;
    try {
      JSONObject b = new JSONObject().put("t", token).put("a", action);
      if (arg != null && !arg.isEmpty()) b.put("arg", arg);
      c = (HttpURLConnection) new URL(BASE + "/api/chase/act").openConnection();
      c.setRequestMethod("POST"); c.setConnectTimeout(15000); c.setReadTimeout(15000); c.setDoOutput(true);
      c.setRequestProperty("content-type", "application/json");
      try (OutputStream o = c.getOutputStream()) { o.write(b.toString().getBytes(StandardCharsets.UTF_8)); }
      int st = c.getResponseCode();
      InputStream in = st < 400 ? c.getInputStream() : c.getErrorStream();
      byte[] buf = in != null ? readAll(in) : new byte[0];
      JSONObject j = new JSONObject(new String(buf, StandardCharsets.UTF_8));
      return st < 400 ? j.optString("msg", "تم") : j.optString("error", "تعذّر التنفيذ");
    } catch (Exception e) {
      return "تعذّر الاتصال، افتح التطبيق";
    } finally { if (c != null) c.disconnect(); }
  }

  private static byte[] readAll(InputStream in) throws java.io.IOException {
    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream(); byte[] b = new byte[4096]; int n;
    while ((n = in.read(b)) > 0) out.write(b, 0, n);
    return out.toByteArray();
  }
}
