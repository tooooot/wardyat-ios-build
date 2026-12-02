// إرسال الدعوة: على أندرويد يُرفق المقطع ملفاً من داخل التطبيق (بلا تحميل من الخادم)، وإلا يفتح واتساب بالرسالة ورابط المقطع.
import 'package:flutter/material.dart';
import '../native.dart';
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
/// كان المقطع يُرفق ملفاً، لكن واتساب حينها يتجاهل الرقم والنص فيضطر المدير للبحث عن الاسم.
/// داخل التطبيق نستعمل رابط واتساب المباشر (whatsapp://) فلا يمرّ بالمتصفح، وإن لم يوجد نرجع إلى wa.me.
Future<void> sendInvite(BuildContext context, String waUrl, {String error = 'تعذّر فتح واتساب على جوالك', bool? native}) async {
  final inApp = native ?? inCapacitor;
  // داخل التطبيق: الدعوة تُفتح في محادثة الرقم بنصها، والمقطع يُرسل بزر ثانٍ ملفاً (واتساب لا يجمع الأمرين)
  final v = inApp ? inviteVideo(waUrl) : null;
  final url = v == null ? waUrl : 'https://wa.me/${v.phone}?text=${Uri.encodeComponent(v.text)}';
  final app = whatsappAppUrl(url);
  var opened = false;
  if (app != null && inApp) {
    try {
      await openExternal(app);
      opened = true;
    } catch (_) {}
  }
  if (!opened && context.mounted) await safeOpen(context, url, error: error);
  if (v != null && context.mounted) {
    final m = ScaffoldMessenger.of(context);
    m.hideCurrentSnackBar();
    m.showSnackBar(SnackBar(
      key: const Key('invite_video_bar'),
      duration: const Duration(seconds: 90),
      content: const Text('أرسلت الرسالة؟ أرسل المقطع التعريفي أيضاً'),
      action: SnackBarAction(
        label: 'أرسل الفيديو',
        onPressed: () async {
          final ok = await Native.shareFileFn(v.asset, '', v.phone);
          if (!ok && context.mounted) await safeOpen(context, waUrl, error: error);
        },
      ),
    ));
  }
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
