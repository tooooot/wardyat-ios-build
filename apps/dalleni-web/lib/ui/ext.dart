import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:url_launcher/url_launcher.dart';
import 'env_stub.dart' if (dart.library.js_interop) 'env_web.dart';

/// يفتح رابطاً خارجياً (واتساب، اتصال، متصفح). داخل الغلاف نستخدم النافذة نفسها فيحوّله النظام إلى التطبيق/المتصفح الخارجي.
Future<void> openExternal(String url) =>
    launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication, webOnlyWindowName: inCapacitor ? '_self' : '_blank').then((_) {});

/// يفتح رابطاً (اتصال/خرائط/واتساب) ويعرض رسالة إن لم يوجد تطبيق يعالجه بدل أن يقع الاستثناء على الشاشة.
Future<void> safeOpen(BuildContext context, String url, {String error = 'تعذّر فتح الرابط على جوالك'}) async {
  try {
    await openExternal(url);
  } catch (_) {
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error)));
  }
}
