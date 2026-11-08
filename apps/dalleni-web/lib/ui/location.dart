import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

/// موقع المستخدم أو null إن رُفض الإذن (لا نخمّن موقعاً). قابل للاستبدال في الاختبارات.
Future<LatLng?> Function() currentLocation = _realLocation;

/// آخر موقع معروف للعميل (تضبطه الشاشة الرئيسية)، لتستعمله الشاشات الأخرى دون طلب إذن جديد
LatLng? lastKnownPos;

Future<LatLng?> _realLocation() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) return null;
    var p = await Geolocator.checkPermission();
    if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
    if (p == LocationPermission.denied || p == LocationPermission.deniedForever) return null;
    try {
      final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 20)));
      return LatLng(pos.latitude, pos.longitude);
    } catch (_) {
      // أول فتح أو إشارة ضعيفة (iPad بلا GPS مثلاً): نستعمل آخر موقع يعرفه الجهاز بدل الرجوع لجدة
      final last = await Geolocator.getLastKnownPosition();
      return last == null ? null : LatLng(last.latitude, last.longitude);
    }
  } catch (_) {
    return null;
  }
}

/// يُستدعى حين فشل تحديد الموقع بعد ضغط المستخدم على زر «موقعي»: يشرح السبب ويفتح الإعدادات إن كان الإذن مرفوضاً نهائياً
/// (على iOS يعني الرفض مرة واحدة أنه نهائي ولا يظهر طلب الإذن ثانية إلا من الإعدادات).
Future<void> showLocationHelp(BuildContext context) async {
  final enabled = await Geolocator.isLocationServiceEnabled();
  final perm = await Geolocator.checkPermission();
  if (!context.mounted) return;
  final blocked = perm == LocationPermission.deniedForever || perm == LocationPermission.denied;
  // أندرويد: إن لم يكن الرفض نهائياً يعيد النظام سؤاله هنا. iOS لا يسأل إلا مرة واحدة في عمر التطبيق فنشرح الخطوات بدقة
  if (enabled && perm == LocationPermission.denied) {
    final again = await Geolocator.requestPermission();
    if (again == LocationPermission.whileInUse || again == LocationPermission.always) return;
  }
  if (!context.mounted) return;
  final msg = !enabled ? 'خدمة الموقع مطفأة في جهازك.\n\nاضغط «فتح الإعدادات» ثم فعّل «الموقع» (Location)، وارجع للتطبيق.'
      : blocked ? 'يحتاج معلم موقعك ليجد الفنيين القريبين منك.\n\nاضغط «فتح الإعدادات» ثم:\n١. اختر «الموقع» (Location)\n٢. اختر «أثناء استخدام التطبيق» (While Using)\n٣. ارجع للتطبيق\n\nأو اضغط على الخريطة لتحديد موقعك بنفسك.'
      : 'تعذّر تحديد موقعك الآن. حاول مرة أخرى في مكان مفتوح، أو اضغط على الخريطة لتحديده بنفسك.';
  await showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      key: const Key('location_help'),
      title: const Text('الموقع غير متاح'),
      content: Text(msg),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إغلاق')),
        if (!enabled || blocked)
          FilledButton(
            key: const Key('location_open_settings'),
            onPressed: () async { Navigator.pop(ctx); if (!enabled) { await Geolocator.openLocationSettings(); } else { await Geolocator.openAppSettings(); } },
            child: const Text('فتح الإعدادات'),
          ),
      ],
    ),
  );
}
