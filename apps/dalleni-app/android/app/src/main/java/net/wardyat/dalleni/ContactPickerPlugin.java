package net.wardyat.dalleni;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** اختيار جهة اتصال واحدة بمنتقي النظام: لا يطلب إذن قراءة جهات الاتصال (النظام يمنح قراءة العنصر المختار وحده). */
@CapacitorPlugin(name = "ContactPicker")
public class ContactPickerPlugin extends Plugin {
  @PluginMethod
  public void pick(PluginCall call) {
    Intent i = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
    startActivityForResult(call, i, "pickResult");
  }

  @ActivityCallback
  private void pickResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) { call.resolve(new JSObject()); return; }
    Uri uri = result.getData().getData();
    String[] cols = { ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER };
    try (Cursor c = getContext().getContentResolver().query(uri, cols, null, null, null)) {
      JSObject o = new JSObject();
      if (c != null && c.moveToFirst()) { o.put("name", c.getString(0)); o.put("phone", c.getString(1)); }
      call.resolve(o);
    } catch (Exception e) {
      call.reject("تعذّر قراءة جهة الاتصال");
    }
  }
}
