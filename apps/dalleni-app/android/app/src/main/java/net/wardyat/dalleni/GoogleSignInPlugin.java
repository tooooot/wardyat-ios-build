package net.wardyat.dalleni;

import android.os.CancellationSignal;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/** دخول Google بقائمة حسابات النظام فوق التطبيق (بلا متصفح). يعيد رمز الهوية للخادم ليتحقق منه. */
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {
  @PluginMethod
  public void signIn(final PluginCall call) {
    String clientId = call.getString("serverClientId", "");
    if (clientId == null || clientId.isEmpty()) { call.reject("no-client"); return; }
    GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).setNonce(call.getString("nonce", "")).build();
    GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
    CredentialManager.create(getContext()).getCredentialAsync(getActivity(), request, new CancellationSignal(),
        ContextCompat.getMainExecutor(getContext()), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
          @Override
          public void onResult(GetCredentialResponse response) {
            Credential c = response.getCredential();
            if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
              JSObject r = new JSObject();
              r.put("id_token", GoogleIdTokenCredential.createFrom(((CustomCredential) c).getData()).getIdToken());
              call.resolve(r);
            } else {
              call.reject("unexpected-credential");
            }
          }

          @Override
          public void onError(GetCredentialException e) {
            if (e instanceof GetCredentialCancellationException) {
              JSObject r = new JSObject();
              r.put("cancelled", true);
              call.resolve(r);
            } else {
              call.reject(String.valueOf(e.getType()));
            }
          }
        });
  }
}
