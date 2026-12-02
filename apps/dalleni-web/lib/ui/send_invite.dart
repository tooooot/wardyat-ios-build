// إرسال الدعوة: يفتح محادثة صاحب الرقم مباشرة والرسالة جاهزة (ورابط المقطع داخل النص)؛ لا يُرفق ملف.
import 'package:flutter/material.dart';
import 'ext.dart';
import 'env_stub.dart' if (dart.library.js_interop) 'env_web.dart' show inCapacitor;

/// المقطع الذي تشير إليه الرسالة، والنص بعد إزالة رابطه. null = لا مقطع
({String asset, String text, String phone})? inviteVideo(String waUrl) {
  final u = Uri.tryParse(waUrl);
  final text = u?.queryParameters['text'];
  if (u == null || text == null) return null;
  final m = RegExp(r'\n?مقطع قصير:\n\S+/v/(sup|shop-v2|tech-v2|est|guide-sup|guide-shop|guide-tech|guide-est)\.mp4\n?').firstMatch(text);
  if (m == null) return null;
  final phone = u.pathSegments.isNotEmpty ? u.pathSegments.first.replaceAll(RegExp(r'\D'), '') : '';
  return (asset: 'v/${m.group(1)}.mp4', text: text.replaceRange(m.start, m.end, '\n'), phone: phone);
}

/// الدعوة تُفتح مباشرة في محادثة صاحب الرقم والرسالة جاهزة (ورابط المقطع داخل النص).
/// لا يُرفق المقطع ملفاً: واتساب حينها يتجاهل الرقم ويطلب اختيار الاسم، وقد يذهب الملف لمحادثة خطأ (حادثة t18).
/// داخل التطبيق نستعمل رابط واتساب المباشر (whatsapp://) فلا يمرّ بالمتصفح، وإن لم يوجد نرجع إلى wa.me.
Future<void> sendInvite(BuildContext context, String waUrl, {String error = 'تعذّر فتح واتساب على جوالك'}) async {
  final app = whatsappAppUrl(waUrl);
  if (app != null && inCapacitor) {
    try {
      await openExternal(app);
      return;
    } catch (_) {}
  }
  if (context.mounted) await safeOpen(context, waUrl, error: error);
}

/// wa.me/<رقم>?text=... ← whatsapp://send?phone=<رقم>&text=... (null إن لم يكن رابط wa.me برقم)
String? whatsappAppUrl(String waUrl) {
  final u = Uri.tryParse(waUrl);
  if (u == null || u.host != 'wa.me' || u.pathSegments.isEmpty) return null;
  final phone = u.pathSegments.first.replaceAll(RegExp(r'\D'), '');
  if (phone.isEmpty) return null;
  final text = u.queryParameters['text'] ?? '';
  return 'whatsapp://send?phone=$phone&text=${Uri.encodeComponent(text)}';
}
