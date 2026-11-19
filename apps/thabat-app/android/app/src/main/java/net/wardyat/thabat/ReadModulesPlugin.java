package net.wardyat.thabat;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** يفتح وحدتي انطلاقة (القراءة) والتلاوة (المصحف) الأصليتين من أزرار ثبات؛ تعود الوعد بعد إغلاقهما. */
@CapacitorPlugin(name = "ReadModules")
public class ReadModulesPlugin extends Plugin {
    @PluginMethod
    public void openReading(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) { call.reject("no url"); return; }
        Intent i = new Intent(getContext(), net.wardyat.labn.Home.class); i.putExtra("tok", url);
        startActivityForResult(call, i, "closed");
    }

    @PluginMethod
    public void openTilawa(PluginCall call) {
        Intent i = new Intent(getContext(), net.wardyat.labn.Tilawa.class);
        i.putExtra("kid", call.getString("kid")); i.putExtra("sess", call.getString("sess")); i.putExtra("origin", call.getString("origin"));
        i.putExtra("page", call.getInt("page", 1));
        startActivityForResult(call, i, "closed");
    }

    @ActivityCallback
    private void closed(PluginCall call, ActivityResult r) { if (call != null) call.resolve(new JSObject()); }
}
