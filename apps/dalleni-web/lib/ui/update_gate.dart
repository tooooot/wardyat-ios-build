import 'package:flutter/foundation.dart' show ValueNotifier, defaultTargetPlatform, TargetPlatform;
import 'package:flutter/material.dart' hide Text;
import 'package:url_launcher/url_launcher.dart';
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'brand_splash.dart';

/// رقم بناء الواجهة المضمّنة في التطبيق. يرفع الخادم «الحد الأدنى» (MIN_UI) عندما يصير تحديث إلزامياً.
/// الافتراضي 0: لا يُطلب تحديث من أحد إلا بقرار.
const int kUiBuild = 1;

class UpdateGate {
  static final needed = ValueNotifier<bool>(false);
  static String? url;

  static Future<void> check() async {
    try {
      final j = await Api.get('/api/app/config');
      final min = (j['minUi'] as num?)?.toInt() ?? 0;
      final ios = defaultTargetPlatform == TargetPlatform.iOS;
      url = (ios ? j['iosUrl'] : j['androidUrl']) as String?;
      needed.value = kUiBuild < min;
    } catch (_) {}   // لا إنترنت أو خادم قديم: لا نحجب التطبيق
  }
}

class UpdateScreen extends StatelessWidget {
  const UpdateScreen({super.key});
  @override
  Widget build(BuildContext context) => Stack(children: [
        const BrandSplash(),
        Positioned(
          left: 24, right: 24, bottom: 64,
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text('يلزم تحديث التطبيق للمتابعة', key: Key('update_msg'), textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 17, decoration: TextDecoration.none, fontWeight: FontWeight.w600)),
            const SizedBox(height: 16),
            Material(
              color: Colors.transparent,
              child: FilledButton(
                key: const Key('update_go'),
                style: FilledButton.styleFrom(minimumSize: const Size(200, 52), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF233D7B)),
                onPressed: () { final u = UpdateGate.url; if (u != null) launchUrl(Uri.parse(u), mode: LaunchMode.externalApplication); },
                child: Text('تحديث'),
              ),
            ),
          ]),
        ),
      ]);
}
