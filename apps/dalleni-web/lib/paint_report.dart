// تقرير ما يُرسم فعلاً على الشاشة (بلا نصوص ولا بيانات): أكبر المساحات الملوّنة بحجمها وموضعها ولونها،
// وعدد النصوص الظاهرة. سببه: شاشات صفراء بلا نص على آيفون صبا وفرح وعلي (2026-12-11) ولا صورة منها.
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'native.dart';

class PaintReport {
  static final Set<String> _sent = {};

  static String _hex(Color c) => '#${(c.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0').toUpperCase()}';

  /// يُحسب ولا يُرسل (للاختبار)
  static String? build() {
    final root = WidgetsBinding.instance.rootElement?.renderObject;
    if (root == null) return null;
    final view = WidgetsBinding.instance.platformDispatcher.views.first;
    final scr = view.physicalSize / view.devicePixelRatio;
    final boxes = <(double, String)>[];
    var texts = 0, emptyTexts = 0;
    void walk(RenderObject o) {
      if (o is RenderBox && o.hasSize && o.attached) {
        Offset at;
        try { at = o.localToGlobal(Offset.zero); } catch (_) { at = Offset.zero; }
        final r = at & o.size;
        final onScreen = r.overlaps(Offset.zero & scr);
        if (onScreen) {
          if (o is RenderParagraph) {
            o.text.toPlainText().trim().isEmpty ? emptyTexts++ : texts++;
          }
          Color? c;
          var kind = '';
          if (o is RenderDecoratedBox && o.decoration is BoxDecoration) { c = (o.decoration as BoxDecoration).color; kind = 'زخرفة'; }
          if (o is RenderPhysicalModel) { c = o.color; kind = 'سطح'; }
          if (o is RenderPhysicalShape) { c = o.color; kind = 'شكل'; }
          // Container(color:) صنفه خاص؛ وأسماء الأصناف مشوّشة في النسخة المنشورة فنسأل عن اللون مباشرة
          if (c == null && o is RenderProxyBox) { try { final v = (o as dynamic).color; if (v is Color) { c = v; kind = 'لون'; } } catch (_) {} }
          if (c != null && c.a > 0.5) {
            final vis = r.intersect(Offset.zero & scr);
            boxes.add((vis.width * vis.height, '$kind ${vis.width.round()}x${vis.height.round()}@${vis.left.round()},${vis.top.round()} ${_hex(c)}'));
          }
        }
      }
      o.visitChildren(walk);
    }
    walk(root);
    boxes.sort((a, b) => b.$1.compareTo(a.$1));
    final area = scr.width * scr.height;
    final big = boxes.take(4).map((b) => '${b.$2} ${(b.$1 * 100 / area).round()}%').join(' | ');
    return 'scr ${scr.width.round()}x${scr.height.round()} نص=$texts فارغ=$emptyTexts | $big';
  }

  /// مرة لكل شاشة في الجلسة
  static void send(String screen) {
    if (_sent.contains(screen) || _sent.length > 30) return;
    _sent.add(screen);
    try {
      final r = build();
      if (r != null) Native.note('paint', '$screen: $r');
    } catch (_) {}
  }
}
