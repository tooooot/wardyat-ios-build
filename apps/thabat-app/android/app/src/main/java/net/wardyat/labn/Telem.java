package net.wardyat.labn;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** قياس مجهول لسلوك الوحدات الأصلية: أحداث تقنية وأعداد فقط (لا نص قرآن ولا صوت ولا اسم). يُرسل إلى /api/diag في ثبات. */
final class Telem {
    private static final JSONArray ev = new JSONArray(), st = new JSONArray();
    private static String did, model, url = "https://thabat.wardyat.net/api/diag", mod = "";
    private static long t0;
    static synchronized void init(Context c, String origin, String module) {
        mod = module == null ? "" : module; if (origin != null && origin.startsWith("http")) url = origin.replaceAll("/+$", "") + "/api/diag";
        if (did != null) return;
        SharedPreferences p = c.getSharedPreferences("telem", 0); did = p.getString("did", null);
        if (did == null) { did = "n" + java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 16); p.edit().putString("did", did).apply(); }
        model = Build.MANUFACTURER + " " + Build.MODEL; t0 = System.currentTimeMillis();
    }
    static synchronized void step(String a, String x) {
        try { JSONObject o = new JSONObject(); o.put("t", System.currentTimeMillis()); o.put("a", a); o.put("x", x == null ? "" : x); st.put(o); while (st.length() > 40) st.remove(0); } catch (Exception ignored) {}
    }
    /** حدث ذو أثر (خلل أو توقف أو ملخص جلسة). */
    static synchronized void ev(String k, String msg) {
        try { JSONObject o = new JSONObject(); o.put("k", k); o.put("t", System.currentTimeMillis()); o.put("msg", msg == null ? "" : msg); o.put("at", mod); if (ev.length() < 30) ev.put(o); } catch (Exception ignored) {}
        step(k, msg == null ? "" : (msg.length() > 36 ? msg.substring(0, 36) : msg));
    }
    static void flush() {
        final String body;
        synchronized (Telem.class) {
            if (did == null || (ev.length() == 0 && st.length() == 0)) return;
            try {
                JSONObject b = new JSONObject(), i = new JSONObject();
                i.put("model", model); i.put("os", "android " + Build.VERSION.RELEASE); i.put("native", true); i.put("app", "mod3"); i.put("page", mod);
                b.put("did", did); b.put("info", i); b.put("events", new JSONArray(ev.toString())); b.put("steps", new JSONArray(st.toString()));
                body = b.toString();
            } catch (Exception e) { return; }
            while (ev.length() > 0) ev.remove(0);
        }
        new Thread(() -> {
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                c.setRequestMethod("POST"); c.setDoOutput(true); c.setConnectTimeout(6000); c.setReadTimeout(8000); c.setRequestProperty("Content-Type", "application/json");
                c.getOutputStream().write(body.getBytes("UTF-8")); c.getResponseCode(); c.disconnect();
            } catch (Exception ignored) {}
        }).start();
    }
}
