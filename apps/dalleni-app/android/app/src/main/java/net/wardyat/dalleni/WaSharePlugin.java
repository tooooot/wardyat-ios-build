package net.wardyat.dalleni;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** يرفق ملفاً من داخل التطبيق (مقطع أو PDF) مع نص، ويفتح محادثة واتساب للرقم. الإرسال بيد المستخدم. */
@CapacitorPlugin(name = "WaShare")
public class WaSharePlugin extends Plugin {
  @PluginMethod
  public void share(PluginCall call) {
    String asset = call.getString("asset", "");
    String text = call.getString("text", "");
    String phone = call.getString("phone", "");
    if (asset == null || !asset.matches("v/[a-z0-9]+(-[a-z0-9]+)*\\.(mp4|pdf)")) { call.reject("bad-asset"); return; }
    try {
      Context ctx = getContext();
      File dir = new File(ctx.getCacheDir(), "share");
      if (!dir.exists() && !dir.mkdirs()) { call.reject("no-cache"); return; }
      File out = new File(dir, "moallem-" + asset.substring(2));
      try (InputStream in = ctx.getAssets().open("public/" + asset); OutputStream os = new FileOutputStream(out)) {
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
      }
      Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", out);
      Intent base = new Intent(Intent.ACTION_SEND);
      base.setType(asset.endsWith(".pdf") ? "application/pdf" : "video/mp4");
      base.putExtra(Intent.EXTRA_STREAM, uri);
      base.putExtra(Intent.EXTRA_TEXT, text);
      base.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      JSObject ok = new JSObject();
      ok.put("sent", true);
      for (String pkg : new String[] { "com.whatsapp", "com.whatsapp.w4b" }) {
        Intent i = new Intent(base);
        i.setPackage(pkg);
        // لا نمرّر "jid": مع ملف مرفق يتصرف واتساب بغير المتوقع (أُرسل الفيديو لمحادثتين). يختار المستخدم المحادثة مرة واحدة.
        try { getActivity().startActivity(i); call.resolve(ok); return; } catch (ActivityNotFoundException ignored) { }
      }
      getActivity().startActivity(Intent.createChooser(base, "أرسل الدعوة"));
      call.resolve(ok);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }
}
