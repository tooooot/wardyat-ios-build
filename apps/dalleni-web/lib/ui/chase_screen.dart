// شاشة الملاحقة الكاملة (قرار المالك 2026-12-10): تظهر فوق كل شيء داخل التطبيق حين يكون عليك دور في طلب متعثر.
// الفني يتحرك أو يتأخر أو يعتذر، والمحل يرسل فنياً آخر، والمشرف يرسل لمحل آخر، والمالك يختار مشرفاً آخر.
// الأزرار والقوائم يحددها الخادم (/api/chase/mine)، والضغطة ترسل رمز الملاحقة إلى /api/chase/act.
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show navKey, session;
import 'package:shared_preferences/shared_preferences.dart';
import '../realtime.dart';
import '../native.dart';
import 'footer.dart' show protoActive;

class ChaseWatcher {
  static StreamSubscription<RtEvent>? _sub;
  static AppLifecycleListener? _life;
  
  static void start() {
    _sub ??= Realtime.events.listen((e) {
      // hello = اتصال جديد بعد انقطاع: قد تكون فاتته ملاحقة
      if (e.type == 'chase' || e.type == 'hello' || (e.type == 'open' && '${e.data['type']}' == 'chase')) check();
    });
    try { _life ??= AppLifecycleListener(onResume: check); } catch (_) {}
    check();
    _askFullScreen();
  }

  /// الفني وصاحب المحل يُعرض عليهما إذن الشاشة الكاملة مرة كل 3 أيام حتى يمنحاه (قرار المالك 2026-12-10)
  static Future<void> _askFullScreen() async {
    try {
      if (session.worker == null && session.net?['shop'] == null) return;
      if (await Native.fullScreenFn(false) != 'denied') return;
      final p = await SharedPreferences.getInstance();
      final last = p.getInt('fs_ask') ?? 0; final now = DateTime.now().millisecondsSinceEpoch;
      if (now - last < 3 * 86400000) return;
      await p.setInt('fs_ask', now);
      final nav = navKey.currentState; if (nav == null) return;
      await nav.push(MaterialPageRoute(fullscreenDialog: true, builder: (_) => Scaffold(
        appBar: AppBar(title: const Text('تنبيه العميل المنتظر')),
        body: const SafeArea(child: Padding(padding: EdgeInsets.all(16), child: FullScreenCard(autoClose: true))),
      )));
    } catch (_) {}
  }

  static void stop() { _sub?.cancel(); _sub = null; }

  static Future<void> check() async {}   // الملاحقة تظهر بطاقةً داخل قروب الطلب في الواجهة الجديدة

}

const _ladder = ['worker', 'open', 'shop', 'supervisor', 'owner'];   // «البدلاء»: أقرب الفنيين بلا إذن المحل (2026-12-10)
const _ladderAr = {'worker': 'الفني', 'open': 'البدلاء', 'shop': 'المحل', 'supervisor': 'المشرف', 'owner': 'المالك'};

class FullScreenCard extends StatefulWidget {
  final bool autoClose;   // صفحة العرض الأول تُغلق وحدها بعد منح الإذن
  const FullScreenCard({super.key, this.autoClose = false});
  @override
  State<FullScreenCard> createState() => _FullScreenCardState();
}

class _FullScreenCardState extends State<FullScreenCard> {
  String st = '';
  AppLifecycleListener? _life;

  @override
  void initState() {
    super.initState();
    _check();
    try { _life = AppLifecycleListener(onResume: _check); } catch (_) {}
  }

  @override
  void dispose() { _life?.dispose(); super.dispose(); }

  Future<void> _check() async {
    final s = await Native.fullScreenFn(false);
    if (!mounted) return;
    if (s != st) setState(() => st = s);
    if (widget.autoClose && s == 'granted') Navigator.of(context).maybePop();
  }

  @override
  Widget build(BuildContext context) {
    if (st != 'denied') return const SizedBox.shrink();
    return Card(
      key: const Key('fullscreen_card'),
      color: const Color(0xFFFFF4D6),
      child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Row(children: [
          Icon(Icons.notifications_active, color: Color(0xFFC5392B), size: 30),
          SizedBox(width: 10),
          Expanded(child: Text('فعّل التنبيه بالشاشة الكاملة', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
        ]),
        const SizedBox(height: 6),
        const Text('حتى يظهر لك تنبيه العميل المنتظر فوق كل التطبيقات ولو كان الجوال مقفلاً. اضغط الزر ثم فعّل المفتاح في الصفحة التي تُفتح، وارجع.', style: TextStyle(fontSize: 14.5, height: 1.4)),
        const SizedBox(height: 10),
        SizedBox(height: 52, child: FilledButton.icon(key: const Key('fullscreen_enable'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC5392B)), onPressed: () => Native.fullScreenFn(true), icon: const Icon(Icons.open_in_new), label: const Text('فعّل الآن', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)))),
      ])),
    );
  }
}

/// إجراء الملاحقة داخل صفحة الطلب نفسه (للفني/المحل/المشرف/المالك): نفس أزرار الشاشة الكاملة بلا مغادرة الطلب
