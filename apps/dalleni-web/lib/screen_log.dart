// النسخة التجريبية وحدها: شريط يعرّف بها، وتسجيل نصوص الشاشة الظاهرة لقراءتها عند الملاحظة.
import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/rendering.dart';
import 'api.dart';
import 'native.dart';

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

  static Future<void> start() async {
    final info = await Native.appInfoFn();
    if (info == null || info['id'] != testPackage) return;
    _on(info['version'] ?? '');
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
    if (_shooting || !active) return;
    final now = DateTime.now();
    if (!force && now.difference(_lastShot).inSeconds < 5) return;
    final b = boundary.currentContext?.findRenderObject();
    if (b is! RenderRepaintBoundary) return;
    _shooting = true;
    _lastShot = now;
    try {
      final img = await b.toImage(pixelRatio: 0.9);
      final data = await img.toByteData(format: ui.ImageByteFormat.png);
      if (data != null) await Api.post('/api/screen-shot', {'pkg': testPackage, 'v': version.value, 'why': why, 'png': base64Encode(data.buffer.asUint8List())});
    } catch (_) {
    } finally {
      _shooting = false;
    }
  }
}
