package net.wardyat.dalleni;

import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** يقرأ «مرجع التثبيت» من Google Play: الرابط يحمل رمز الدعوة (moallem_l_<token>) فيعرف التطبيق دعوته بلا سؤال. */
@CapacitorPlugin(name = "InstallReferrer")
public class InstallReferrerPlugin extends Plugin {
    @PluginMethod
    public void get(final PluginCall call) {
        final InstallReferrerClient client = InstallReferrerClient.newBuilder(getContext()).build();
        try {
            client.startConnection(new InstallReferrerStateListener() {
                @Override
                public void onInstallReferrerSetupFinished(int code) {
                    JSObject o = new JSObject();
                    try {
                        if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
                            o.put("referrer", client.getInstallReferrer().getInstallReferrer());
                        }
                    } catch (Exception e) { /* بلا مرجع */ }
                    try { client.endConnection(); } catch (Exception e) { }
                    call.resolve(o);
                }
                @Override
                public void onInstallReferrerServiceDisconnected() { }
            });
        } catch (Exception e) {
            call.resolve(new JSObject());
        }
    }
}
