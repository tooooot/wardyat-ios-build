// إرسال الدعوة: محادثة صاحب الرقم مباشرة والرسالة جاهزة، وزر ثانٍ يرسل المقطع ملفاً مرة واحدة لكل رقم.
import 'package:flutter/material.dart' hide Text;
import '../api.dart';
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
  // ثلاث خطوات متتالية: الرسالة (فُتحت)، ثم الفيديو التعريفي ملفاً، ثم فيديو المهام ملفاً
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    isDismissible: false,
    enableDrag: false,
    builder: (_) => _InviteSteps(phone: v.phone, intro: v.asset, waUrl: waUrl, error: error),
  );
}

/// «v/est-en.mp4» ← «v/guide-est-en.mp4»
String? guideOf(String intro) {
  final m = RegExp(r'^v/(sup|shop-v2|tech-v2|est)((?:-[a-z]+)?)\.mp4$').firstMatch(intro);
  if (m == null) return null;
  const names = {'sup': 'guide-sup', 'shop-v2': 'guide-shop', 'tech-v2': 'guide-tech', 'est': 'guide-est'};
  return 'v/${names[m.group(1)]}${m.group(2)}.mp4';
}

class _InviteSteps extends StatefulWidget {
  const _InviteSteps({required this.phone, required this.intro, required this.waUrl, required this.error});
  final String phone, intro, waUrl, error;
  @override
  State<_InviteSteps> createState() => _InviteStepsState();
}

class _InviteStepsState extends State<_InviteSteps> {
  int done = 1;

  Future<void> _send(String asset, int step) async {
    // الفيديو رابطاً داخل الرسالة نفسها: يُفتح محادثة صاحب الرقم مباشرة بلا بحث في قائمة واتساب (شكوى المالك 2026-12-14)
    final text = step == 2 ? 'شاهد هذا الفيديو القصير: يشرح لك كيف يعمل «معلم» 🌟\n${Api.base}/$asset' : 'وهذا فيديو يشرح لك مهامك بعد التسجيل 🙏\n${Api.base}/$asset';
    final url = 'https://wa.me/${widget.phone}?text=${Uri.encodeComponent(text)}';
    final app = whatsappAppUrl(url);
    var opened = false;
    if (app != null && inCapacitor) { try { await openExternal(app); opened = true; } catch (_) {} }
    if (!opened && mounted) await safeOpen(context, url, error: widget.error);
    if (mounted) setState(() => done = step);
  }

  Widget _row(int n, String label, VoidCallback? onTap) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: done >= n
            ? OutlinedButton.icon(key: Key('invite_step_$n'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: onTap, icon: const Icon(Icons.check_circle, color: Color(0xFF12805C)), label: Text(label))
            : FilledButton.icon(key: Key('invite_step_$n'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: done == n - 1 ? onTap : null, icon: CircleAvatar(radius: 11, child: Text('$n', style: const TextStyle(fontSize: 13))), label: Text(label)),
      );

  @override
  Widget build(BuildContext context) {
    final guide = guideOf(widget.intro);
    final p = widget.phone;
    return SafeArea(
      child: Padding(
        key: const Key('invite_steps'),
        padding: const EdgeInsets.all(16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('أكمل الإرسال', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          Text('كل خطوة تفتح محادثة صاحب الرقم …${p.length > 4 ? p.substring(p.length - 4) : p} مباشرة والرسالة جاهزة: اضغط «إرسال» فقط'),
          _row(1, 'رسالة الدعوة', null),
          _row(2, 'الفيديو التعريفي', () => _send(widget.intro, 2)),
          if (guide != null) _row(3, 'فيديو المهام', () => _send(guide, 3)),
          const SizedBox(height: 6),
          TextButton(key: const Key('invite_steps_close'), onPressed: () => Navigator.pop(context), child: const Text('إغلاق')),
        ]),
      ),
    );
  }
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

/// بعد تسجيل «أُرسلت»: إن كانت للدعوة رسالة تالية (فيديو التعريف بعد رسالة الدعوة) تُعرض فوراً، فلا يبحث عنها المرسل.
/// الإرسال يدوي دائماً: يفتح واتساب ثم يسأل «هل أرسلتَ؟» ولا يُسجَّل شيء بلا تأكيد.
Future<void> offerNextStage(BuildContext context, Map<String, dynamic>? res, String name, String sentUrl) async {
  final nx = res == null || res['next'] is! Map ? null : Map<String, dynamic>.from(res['next'] as Map);
  if (nx == null || !context.mounted) return;
  final go = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      key: const Key('next_stage_dialog'),
      title: Text('أُرسلت الدعوة. أرسل ${nx['label']} الآن؟'),
      content: Text('الرسالة التالية لـ${name.isEmpty ? 'المدعو' : name} جاهزة، وإرسالها بيدك.'),
      actions: [
        TextButton(key: const Key('next_stage_later'), onPressed: () => Navigator.pop(ctx, false), child: const Text('لاحقاً')),
        FilledButton(key: const Key('next_stage_go'), onPressed: () => Navigator.pop(ctx, true), child: Text('أرسل ${nx['label']}')),
      ],
    ),
  );
  if (go != true || !context.mounted) return;
  await sendInvite(context, '${nx['wa']}');
  if (!context.mounted || !await confirmDidSend(context, name)) return;
  try { await Api.post(sentUrl, {'kind': nx['kind']}); } catch (_) {}
}
