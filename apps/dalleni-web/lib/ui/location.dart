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
    final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 12)));
    return LatLng(pos.latitude, pos.longitude);
  } catch (_) {
    return null;
  }
}
