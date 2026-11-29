// النسخة التجريبية وحدها: شريط يعرّف بها، وتسجيل نصوص الشاشة الظاهرة لقراءتها عند الملاحظة.
import 'dart:async';
import 'package:flutter/material.dart';
import 'api.dart';
import 'native.dart';

class ScreenLog {
  static const testPackage = 'net.wardyat.dalleni.test';
  /// null = نسخة عادية: لا شريط ولا تسجيل
  static final ValueNotifier<String?> version = ValueNotifier<String?>(null);
  static Timer? _timer;
  static String _last = '';

  static bool get active => version.value != null;

  static Future<void> start() async {
    final info = await Native.appInfoFn();
    if (info == null || info['id'] != testPackage) return;
    version.value = info['version'] ?? '';
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 2), (_) => capture());
  }

  static void stop() {
    _timer?.cancel();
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
  }
}
