// إرسال الدعوة: محادثة صاحب الرقم مباشرة والرسالة جاهزة، وزر ثانٍ يرسل المقطع ملفاً مرة واحدة لكل رقم.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../native.dart';
import 'ext.dart';
import 'env_stub.dart' if (dart.library.js_interop) 'env_web.dart' show inCapacitor;

/// المقطع الذي تشير إليه الرسالة، والنص بعد إزالة رابطه. null = لا مقطع
({String asset, String text, String phone})? inviteVideo(String waUrl) {
  final u = Uri.tryParse(waUrl);
  final text = u?.queryParameters['text'];
  if (u == null || text == null) return null;
  final m = RegExp(r'\n?[^\n]{1,40}:\n\S+/v/((?:sup|shop-v2|tech-v2|est|guide-sup|guide-shop|guide-tech|guide-est)(?:-(?:ur|bn|hi|en|fil))?)\.mp4\n?').firstMatch(text);
  if (m == null) return null;
  final phone = u.pathSegments.isNotEmpty ? u.pathSegments.first.replaceAll(RegExp(r'\D'), '') : '';
  return (asset: 'v/${m.group(1)}.mp4', text: text.replaceRange(m.start, m.end, '\n'), phone: phone);
}

/// ما أُرسل فيديوه في هذه الجلسة (رقم|مقطع) → وقت الإرسال: يمنع تكرار الفيديو لنفس الشخص
final Map<String, DateTime> _videoSent = {};
bool _videoBusy = false;

/// للاختبار فقط
void resetInviteVideoGuard() { _videoSent.clear(); _videoBusy = false; }

/// الدعوة تُفتح مباشرة في محادثة صاحب الرقم والرسالة جاهزة (بلا رابط المقطع داخل التطبيق).
/// المقطع يُرسل بزر ثانٍ ملفاً، مرة واحدة لكل رقم: واتساب يتجاهل الرقم مع الملف فلا يجوز تكراره بالخطأ (حادثة t18).
Future<void> sendInvite(BuildContext context, String waUrl, {String error = 'تعذّر فتح واتساب على جوالك', bool? native}) async {
  final inApp = native ?? inCapacitor;
  final m = ScaffoldMessenger.of(context);
  m.clearSnackBars();   // لا يبقى شريط فيديو دعوة سابقة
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
  if (v == null || !context.mounted) return;
  final key = '${v.phone}|${v.asset}';
  m.clearSnackBars();
  m.showSnackBar(SnackBar(
    key: const Key('invite_video_bar'),
    duration: const Duration(seconds: 12),
    persist: false,            // الشريط ذو الزر يبقى للأبد افتراضياً: يختفي وحده، وله ✕، ويُسحب
    showCloseIcon: true,
    dismissDirection: DismissDirection.horizontal,
    content: Text('أرسلت الرسالة؟ للمقطع: اختر صاحب الرقم ${v.phone.length > 4 ? '…${v.phone.substring(v.phone.length - 4)}' : v.phone} من قائمة واتساب واضغط إرسال مرة واحدة'),
    action: SnackBarAction(
      label: 'أرسل الفيديو',
      onPressed: () => sendGuideVideo(context, phone: v.phone, asset: v.asset, fallbackUrl: waUrl, error: error),
    ),
  ));
}

/// بعد العودة من واتساب: التطبيق لا يعرف إن ضُغط «إرسال»، فيسأل صاحبه ولا يسجّل «أُرسلت» إلا بجوابه (ملاحظة المالك 2026-12-07)
Future<bool> confirmDidSend(BuildContext context, String name) async {
  if (!context.mounted) return false;
  final r = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => AlertDialog(
      key: const Key('sent_dialog'),
      title: Text(name.isEmpty ? 'هل أرسلتَ الرسالة؟' : 'هل أرسلتَ الرسالة إلى $name؟'),
      content: const Text('إن أغلقتَ واتساب دون إرسال فاختر «لا، لم أرسل»، فلا نسجّل أنها أُرسلت.'),
      actions: [
        TextButton(key: const Key('sent_no'), onPressed: () => Navigator.pop(ctx, false), child: const Text('لا، لم أرسل')),
        FilledButton(key: const Key('sent_yes'), onPressed: () => Navigator.pop(ctx, true), child: const Text('نعم، أرسلتها')),
      ],
    ),
  );
  return r == true;
}

/// كل إرسال يخرج من التطبيق: يفتح واتساب ثم يسأل «هل أرسلتَ؟». لا يُسجَّل شيء إلا إن قال نعم
Future<bool> sendAndAsk(BuildContext context, String url, {String name = ''}) async {
  try {
    await openExternal(url);
  } catch (_) {
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر فتح واتساب. تأكد أنه مثبّت على جوالك.')));
    return false;
  }
  if (!context.mounted) return false;
  return confirmDidSend(context, name);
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

/// يرسل فيديو الشرح ملفاً وحده إلى هذا الرقم (لمن فقد الفيديو أو الرابط)، مع حارس يمنع تكراره بالخطأ لنفس الرقم
Future<void> sendGuideVideo(BuildContext context, {required String phone, required String asset, String name = '', String? fallbackUrl, String error = 'تعذّر فتح واتساب على جوالك'}) async {
  if (_videoBusy) return;
  final key = '$phone|$asset';
  final before = _videoSent[key];
  if (before != null && context.mounted) {
    final again = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('أُرسل الفيديو لهذا الرقم قبل قليل'),
        content: const Text('هل تريد إرساله مرة ثانية؟'),
        actions: [
          TextButton(key: const Key('video_again_no'), onPressed: () => Navigator.pop(c, false), child: const Text('لا')),
          FilledButton(key: const Key('video_again_yes'), onPressed: () => Navigator.pop(c, true), child: const Text('نعم، أرسله')),
        ],
      ),
    );
    if (again != true) return;
  }
  _videoBusy = true;
  try {
    final ok = await Native.shareFileFn(asset, '', phone);
    if (!ok && context.mounted && fallbackUrl != null) await safeOpen(context, fallbackUrl, error: error);
    // سؤال الإرسال للفيديو أيضاً: من قال «لا» يُرسله ثانية بلا تحذير التكرار
    if ((ok || fallbackUrl != null) && context.mounted && await confirmDidSend(context, name) && ok) _videoSent[key] = DateTime.now();
  } finally {
    _videoBusy = false;
  }
}
