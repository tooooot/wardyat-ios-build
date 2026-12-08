package com.petroshift.app;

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

/** منتقي جهات الاتصال (بلا إذن: يعيد الجهة المختارة فقط) + استلام رابط الدعوة petro://invite/<token>. */
@CapacitorPlugin(name = "ContactPick")
public class ContactPickPlugin extends Plugin {
    private static String pendingInvite;
    private static ContactPickPlugin instance;

    @Override
    public void load() { instance = this; }

    /** الرمز ٦٤ خانة سداسية فقط، وإلا يُتجاهل */
    static String tokenOf(Intent i) {
        if (i == null) return null;
        Uri u = i.getData();
        if (u == null || !"petro".equals(u.getScheme()) || !"invite".equals(u.getHost())) return null;
        String t = u.getLastPathSegment();
        return t != null && t.matches("[0-9a-f]{64}") ? t : null;
    }

    static void setPending(String t) { pendingInvite = t; }

    static void deliver(String t) {
        if (t == null) return;
        if (instance != null) {
            JSObject d = new JSObject();
            d.put("token", t);
            instance.notifyListeners("invite", d);
            pendingInvite = null;
        } else pendingInvite = t;
    }

    @PluginMethod
    public void takePendingInvite(PluginCall call) {
        JSObject o = new JSObject();
        if (pendingInvite != null) o.put("token", pendingInvite);
        pendingInvite = null;
        call.resolve(o);
    }

    @PluginMethod
    public void pick(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
        // بعض الأجهزة تفتح «الملفات» لهذا الطلب: نختار تطبيق الجهات صراحة (علاج معلم)
        for (android.content.pm.ResolveInfo r : getContext().getPackageManager().queryIntentActivities(i, 0)) {
            String p = r.activityInfo.packageName.toLowerCase();
            if (p.contains("documentsui") || p.contains("filemanager") || p.contains("fileexplorer") || p.endsWith(".files") || p.contains(".files.") || p.contains("myfiles")) continue;
            i.setPackage(r.activityInfo.packageName);
            break;
        }
        startActivityForResult(call, i, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult r) {
        if (call == null) return;
        JSObject o = new JSObject();
        if (r.getResultCode() == Activity.RESULT_OK && r.getData() != null && r.getData().getData() != null) {
            try (Cursor c = getContext().getContentResolver().query(r.getData().getData(),
                    new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER}, null, null, null)) {
                if (c != null && c.moveToFirst()) { o.put("name", c.getString(0)); o.put("phone", c.getString(1)); }
            } catch (Exception ignored) { /* لا نتيجة */ }
        }
        call.resolve(o);
    }
}
