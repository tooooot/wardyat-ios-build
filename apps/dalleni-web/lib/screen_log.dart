// النسخة التجريبية وحدها: شريط يعرّف بها، وتسجيل نصوص الشاشة الظاهرة لقراءتها عند الملاحظة.
import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/rendering.dart';
import 'api.dart';

class ScreenLog {
  static const testPackage = 'net.wardyat.dalleni.test';
  /// null = نسخة عادية: لا شريط ولا تسجيل
  static final ValueNotifier<String?> version = ValueNotifier<String?>(null);
  static Timer? _timer;
  static String _last = '';
  /// حدّ الرسم الذي تُلتقط منه لقطة الشاشة (يلفّ التطبيق كله في النسخة التجريبية)
  static final GlobalKey boundary = GlobalKey();
  static DateTime _lastShot = DateTime.fromMillisecondsSinceEpoch(0);
  static bool _shooting = false;

  static bool get active => version.value != null;

  /// آيفون: تصوير الشاشة من داخل الويب (toImage) يُعطب رسم التطبيق (شاشات صفراء بلا نص عند صبا وفرح 2026-12-11) فلا لقطات صور عليه؛ النصوص والضغطات تبقى
  static bool get _noImages => defaultTargetPlatform == TargetPlatform.iOS;

  /// عين معلم (قرار المالك 2026-12-11): بموافقة المستخدم مرة واحدة تُلتقط صورة عند المشكلة فقط
  /// (شاشة فارغة، عطل، فشل اتصال)، بدقة منخفضة، وتُحذف بعد 3 أيام. لا تسجيل دائم
  static final ValueNotifier<bool> consent = ValueNotifier<bool>(false);
  static DateTime _lastProblem = DateTime.fromMillisecondsSinceEpoch(0);
  static int _problems = 0;
  static String _lastWhy = '';

  static void problem(String why) {
    if (!consent.value || active) return;
    final now = DateTime.now();
    if (_problems >= 15 || (why == _lastWhy && now.difference(_lastProblem).inMinutes < 10) || now.difference(_lastProblem).inSeconds < 30) return;
    _lastProblem = now; _lastWhy = why; _problems++;
    Timer(const Duration(milliseconds: 600), () => _problemShot(why));
  }

  static Future<void> _problemShot(String why) async {
    if (_noImages) return;
    final b = boundary.currentContext?.findRenderObject();
    if (b is! RenderRepaintBoundary) return;
    try {
      final img = await b.toImage(pixelRatio: 0.5);
      final data = await img.toByteData(format: ui.ImageByteFormat.png);
      if (data != null) await Api.post('/api/screen-shot', {'problem': true, 'why': why, 'png': base64Encode(data.buffer.asUint8List())});
    } catch (_) {}
  }

  /// الموافقة من حسابه (تبقى بعد إعادة التثبيت)؛ ولم يُجب بعد: نسأله مرة واحدة على الرئيسية، لا فوق التسجيل
  static bool _asking = false;
  static void syncConsent(GlobalKey<NavigatorState> nav) {
    final u = session0?.call();
    if (u == null) { consent.value = false; return; }
    consent.value = u['eyeOk'] == true || u['recOk'] == true;
    if (u['recOk'] != null || _asking) return;   // تصوير شاشات معلم لكل المستخدمين بموافقتهم (قرار المالك 2026-12-11)
    _asking = true;
    Timer(const Duration(seconds: 25), () async {
      final n = nav.currentState;
      if (n == null || n.canPop() || session0?.call() == null) { _asking = false; return; }
      final ok = await showDialog<bool>(
        context: n.context,
        barrierDismissible: false,
        builder: (c) => AlertDialog(
          key: const Key('eye_consent'),
          title: const Text('ساعدنا نحسّن معلم'),
          content: const Text('نصوّر شاشات تطبيق معلم وضغطاتك داخله فقط (لا شيء من جوالك أو برامجه الأخرى) ليراها فريق الدعم ويصلح ما يواجهك.\n\nتظهر نقطة حمراء صغيرة أثناء التصوير، ويتوقف عند الخروج من التطبيق، وتُحذف الصور بعد 3 أيام. توقفه متى شئت من القائمة ⋮ ← «تصوير الشاشات».'),
          actions: [
            TextButton(key: const Key('eye_no'), onPressed: () => Navigator.pop(c, false), child: const Text('لا، شكراً')),
            FilledButton(key: const Key('eye_yes'), onPressed: () => Navigator.pop(c, true), child: const Text('موافق')),
          ],
        ),
      );
      await setRec(ok == true);
      _asking = false;
    });
  }
  /// تشغيل/إيقاف تصوير الشاشات بموافقته: يحفظ في حسابه ويبدأ فوراً
  static Future<void> setRec(bool on) async {
    try { await Api.post('/api/me/rec', {'on': on}); } catch (_) { return; }
    final cur = session0?.call();
    if (cur != null) { cur['recOk'] = on; cur['record'] = on; if (on) cur['eyeOk'] = true; }
    consent.value = on || (cur?['eyeOk'] == true);
    team(on);
  }

  /// يُضبط من main: المستخدم الحالي (تفادياً لاستيراد دائري)
  static Map<String, dynamic>? Function()? session0;

  /// شاشة فارغة: بعد ثوانٍ من فتح الشاشة أو التبويب لا نص يُذكر عليها
  static void checkEmpty(String screen) {
    if (!consent.value) return;
    Timer(const Duration(seconds: 4), () {
      if (visibleTexts().length < 4) problem('شاشة فارغة: $screen');
    });
  }

  static Future<void> start() async {
    // النسخة التجريبية المسجِّلة (net.wardyat.dalleni.test) حُذفت نهائياً بأمر المالك 2027-01-02:
    // لا شريط «تجريبية» ولا تسجيل دائم. يبقى فقط تسجيل «تجربة الفريق» لمن وافق، و«العين» عند المشكلة.
    return;
  }

  /// تجربة الفريق: الخادم يطلب التسجيل لحسابات محددة وافق أصحابها
  static bool _team = false;
  static void team(bool on) {
    if (on && !active) {
      _team = true;
      _on('');
    } else if (!on && _team) {
      _team = false;
      stop();
    }
  }

  static void _on(String v) {
    version.value = v;
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 2), (_) => capture());
    GestureBinding.instance.pointerRouter.addGlobalRoute(onPointer);
  }

  static void stop() {
    _timer?.cancel();
    GestureBinding.instance.pointerRouter.removeGlobalRoute(onPointer);
    version.value = null;
    _last = '';
  }

  /// نصوص ما هو ظاهر الآن (لا ما تحته من شاشات)
  static List<String> visibleTexts() {
    final out = <String>[];
    void walk(Element e) {
      final w = e.widget;
      if (w is Text) {
        final s = (w.data ?? w.textSpan?.toPlainText() ?? '').trim();
        if (s.isNotEmpty && out.length < 80) out.add(s);
        return;
      }
      e.debugVisitOnstageChildren(walk);
    }

    final root = WidgetsBinding.instance.rootElement;
    if (root != null) walk(root);
    return out;
  }

  static Future<void> capture() async {
    final texts = visibleTexts();
    final key = texts.join('|');
    if (texts.isEmpty || key == _last) return;
    _last = key;
    try {
      await Api.post('/api/screen-log', {'pkg': testPackage, 'v': version.value, 'texts': texts});
    } catch (_) {}
    unawaited(shot('تغيّرت الشاشة'));
  }

  /// سطر تشخيص يظهر في سجل المراقبة (النسخة التجريبية وحدها): مثل مراحل ربط الدعوة
  static void note(String what) {
    if (!active) return;
    Api.post('/api/screen-log', {'pkg': testPackage, 'v': version.value, 'texts': ['🔗 $what']}).catchError((_) => <String, dynamic>{});
  }

  /// كل ضغطة: نص العنصر الذي لُمس، ثم لقطة بعدها بثانية ونصف لنرى أثرها
  static void onPointer(PointerEvent e) {
    if (e is! PointerUpEvent) return;
    final r = HitTestResult();
    WidgetsBinding.instance.hitTestInView(r, e.position, e.viewId);
    String label = '';
    for (final en in r.path) {
      final t = en.target;
      if (t is RenderParagraph) { label = t.text.toPlainText().trim(); break; }
    }
    final txt = '👆 ${label.isEmpty ? 'ضغطة بلا نص' : label} (${e.position.dx.round()}, ${e.position.dy.round()})';
    Api.post('/api/screen-log', {'pkg': testPackage, 'v': version.value, 'texts': [txt]}).catchError((_) => <String, dynamic>{});
    Timer(const Duration(milliseconds: 1500), () => shot('بعد الضغط', force: true));
  }

  /// لقطة لشاشة التطبيق ترفع إلى الخادم للتشخيص (النسخة التجريبية وحدها، والشريط الأحمر يعلم صاحبها)
  static Future<void> shot(String why, {bool force = false}) async {
    if (_shooting || !active || _noImages) return;
    final now = DateTime.now();
    if (!force && now.difference(_lastShot).inSeconds < 5) return;
    final b = boundary.currentContext?.findRenderObject();
    if (b is! RenderRepaintBoundary) return;
    _shooting = true;
    _lastShot = now;
    try {
      final img = await b.toImage(pixelRatio: version.value == '' ? 0.6 : 0.9);
      final data = await img.toByteData(format: ui.ImageByteFormat.png);
      if (data != null) await Api.post('/api/screen-shot', {'pkg': testPackage, 'v': version.value, 'why': why, 'png': base64Encode(data.buffer.asUint8List())});
    } catch (_) {
    } finally {
      _shooting = false;
    }
  }
}
