import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';

/// موقع المستخدم أو null إن رُفض الإذن (لا نخمّن موقعاً). قابل للاستبدال في الاختبارات.
Future<LatLng?> Function() currentLocation = _realLocation;

/// آخر موقع معروف للعميل (تضبطه الشاشة الرئيسية)، لتستعمله الشاشات الأخرى دون طلب إذن جديد
LatLng? lastKnownPos;

int _diagSent = 0;
/// سطر تشخيص لسجل الخادم (kind=geo): الإذن والنتيجة بإحداثيات تقريبية (منزلتان ≈ 1 كم) ودقة الجهاز، دون هوية. أقصى 6 في الجلسة.
void _diag(String text) {
  if (_diagSent >= 6) return;
  _diagSent++;
  () async {
    try { await Api.post('/api/client-error', {'kind': 'geo', 'text': text, 'page': 'location'}); } catch (_) {}
  }();
}

String _coarse(double lat, double lng) => '${lat.toStringAsFixed(2)},${lng.toStringAsFixed(2)}';

Future<LatLng?> _realLocation() async {
  var step = 'start';
  try {
    step = 'service';
    final enabled = await Geolocator.isLocationServiceEnabled();
    if (!enabled) { _diag('service=off'); return null; }
    step = 'perm';
    var p = await Geolocator.checkPermission();
    final before = p.name;
    if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
    if (p == LocationPermission.denied || p == LocationPermission.deniedForever) { _diag('perm before=$before after=${p.name}'); return null; }
    try {
      step = 'fix';
      final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 20)));
      _diag('ok perm=${p.name} at=${_coarse(pos.latitude, pos.longitude)} acc=${pos.accuracy.round()}m');
      return LatLng(pos.latitude, pos.longitude);
    } catch (e) {
      // أول فتح أو إشارة ضعيفة (iPad بلا GPS مثلاً): نستعمل آخر موقع يعرفه الجهاز بدل الرجوع لجدة
      final err = e.toString().replaceAll(RegExp(r'\s+'), ' ');
      final last = kIsWeb ? null : await Geolocator.getLastKnownPosition();   // غير مدعوم على الويب (كان يُبلَّغ عطلاً)
      _diag('fix-failed perm=${p.name} err=${err.length > 90 ? err.substring(0, 90) : err} last=${last == null ? 'none' : _coarse(last.latitude, last.longitude)}');
      return last == null ? null : LatLng(last.latitude, last.longitude);
    }
  } catch (e) {
    _diag('fail step=$step ${e.toString().length > 90 ? e.toString().substring(0, 90) : e}');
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
