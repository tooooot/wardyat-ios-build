// إرسال الدعوة: على أندرويد يُرفق المقطع ملفاً من داخل التطبيق (بلا تحميل من الخادم)، وإلا يفتح واتساب بالرسالة ورابط المقطع.
import 'package:flutter/material.dart';
import 'ext.dart';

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
Future<void> sendInvite(BuildContext context, String waUrl, {String error = 'تعذّر فتح واتساب على جوالك'}) async {
  if (context.mounted) await safeOpen(context, waUrl, error: error);
}
