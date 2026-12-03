package net.wardyat.dalleni;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import java.util.List;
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
  /** تطبيقات الملفات تعلن أنها تلتقط هذا الطلب في بعض الأجهزة فيُفتح «الملفات» بدل جهات الاتصال: نستبعدها ونختار تطبيق الجهات صراحة */
  private static boolean isFiles(String pkg) {
    String p = pkg.toLowerCase();
    return p.contains("documentsui") || p.contains("filemanager") || p.contains("fileexplorer") || p.endsWith(".files") || p.contains(".files.") || p.contains("myfiles");
  }

  private String contactsApp(Intent i, StringBuilder seen) {
    PackageManager pm = getContext().getPackageManager();
    List<ResolveInfo> list = pm.queryIntentActivities(i, 0);
    String best = null;
    for (ResolveInfo r : list) {
      String pkg = r.activityInfo.packageName;
      seen.append(pkg).append(',');
      if (best == null && !isFiles(pkg)) best = pkg;
    }
    return best;
  }

  @PluginMethod
  public void pick(PluginCall call) {
    StringBuilder seen = new StringBuilder();
    Intent phone = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
    String pkg = contactsApp(phone, seen);
    if (pkg != null) { phone.setPackage(pkg); startActivityForResult(call, phone, "pickResult"); return; }
    // لا تطبيق جهات يلتقط اختيار الأرقام: نجرّب اختيار الجهة نفسها ثم نقرأ رقمها
    Intent contact = new Intent(Intent.ACTION_PICK, ContactsContract.Contacts.CONTENT_URI);
    pkg = contactsApp(contact, seen);
    if (pkg != null) { contact.setPackage(pkg); startActivityForResult(call, contact, "pickContactResult"); return; }
    JSObject o = new JSObject();
    o.put("error", "no_contacts_app");
    o.put("handlers", seen.toString());
    call.resolve(o);
  }

  @ActivityCallback
  private void pickContactResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) { call.resolve(new JSObject()); return; }
    Uri uri = result.getData().getData();
    JSObject o = new JSObject();
    try (Cursor n = getContext().getContentResolver().query(uri, new String[] { ContactsContract.Contacts.DISPLAY_NAME }, null, null, null)) {
      if (n != null && n.moveToFirst()) o.put("name", n.getString(0));
    } catch (Exception ignored) { }
    Uri data = Uri.withAppendedPath(uri, ContactsContract.Contacts.Data.CONTENT_DIRECTORY);
    try (Cursor c = getContext().getContentResolver().query(data, new String[] { ContactsContract.CommonDataKinds.Phone.NUMBER }, ContactsContract.Data.MIMETYPE + "=?", new String[] { ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE }, null)) {
      if (c != null && c.moveToFirst()) o.put("phone", c.getString(0));
    } catch (Exception e) {
      call.reject("تعذّر قراءة جهة الاتصال");
      return;
    }
    call.resolve(o);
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
