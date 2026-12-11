// العين: يسجّل الشاشات والضغطات والخمول ويرسلها دفعات للخادم (خط زمني لكل مستخدم). أسماء فقط، لا محتوى.
import 'dart:async';
import 'dart:math';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:flutter/rendering.dart';
import 'package:fanni/i18n/i18n.dart' as w show Text;
import 'package:shared_preferences/shared_preferences.dart';
import 'api.dart';
import 'screen_log.dart';
import 'paint_report.dart';

class Eye with WidgetsBindingObserver {
  static final Eye I = Eye._();
  Eye._();
  static const version = '1.7';
  final List<Map<String, dynamic>> _buf = [];
  String? _did; String screen = ''; Timer? _flush; Timer? _idle; Offset? _down; bool _on = false;
  /// قابل للإيقاف في الاختبارات
  static bool enabled = true;

  /// يزيل المعرّفات من مفتاح الزر: tp_shop:p1abc → tp_shop
  static String normKey(String k) => k.split(RegExp(r'[_:]')).where((s) => s.isNotEmpty && !(s.length >= 4 && RegExp(r'\d').hasMatch(s))).join('_').replaceAll(RegExp(r'[^\p{L}\p{N}_]', unicode: true), '');
  /// اسم الشاشة: أول كلمة من عنوان شريطها
  static String screenOf(String? title) => (title ?? '').trim().split(RegExp(r'\s+')).first;

  void start() {
    if (_on || !enabled) return;
    _on = true;
    WidgetsBinding.instance.addObserver(this);
    GestureBinding.instance.pointerRouter.addGlobalRoute(_pointer);
    _flush = Timer.periodic(const Duration(seconds: 10), (_) => send());
  }

  bool get active => _on;
  List<Map<String, dynamic>> get pending => List.unmodifiable(_buf);
  void stop() {
    if (!_on) return;
    _on = false;
    _flush?.cancel(); _idle?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    GestureBinding.instance.pointerRouter.removeGlobalRoute(_pointer);
    _buf.clear();
  }

  void log(String k, [String n = '']) {
    if (!enabled || !_on) return;
    _buf.add({'t': DateTime.now().millisecondsSinceEpoch, 'k': k, 'n': n, if (screen.isNotEmpty) 's': screen});
    if (_buf.length > 200) _buf.removeRange(0, _buf.length - 200);
    _armIdle();
  }

  void _armIdle() {
    _idle?.cancel();
    _idle = Timer(const Duration(seconds: 45), () { log('idle', screen); });
  }

  void setScreen(String name) {
    if (name.isEmpty || name == screen) return;
    screen = name;
    log('screen', name);
    ScreenLog.checkEmpty(name);
    Timer(const Duration(seconds: 3), () => PaintReport.send(name));
  }

  final List<(String, DateTime)> _taps = [];
  void _pointer(PointerEvent e) {
    if (e is PointerDownEvent) { _down = e.position; return; }
    if (e is! PointerUpEvent || _down == null) return;
    final moved = (e.position - _down!).distance; _down = null;
    if (moved > 18) return;
    final key = _keyAt(e.position);
    if (key != null) {
      log('tap', key);
      if (key.startsWith('nav_')) { ScreenLog.checkEmpty('$screen ← $key'); Timer(const Duration(seconds: 3), () => PaintReport.send('$screen ← $key')); }
      // ضغطات متكررة على الزر نفسه (3 في 10 ثوانٍ): غالباً لا يستجيب، فلقطة للمشكلة (عين معلم)
      final now = DateTime.now();
      _taps.removeWhere((x) => now.difference(x.$2).inSeconds > 10);
      _taps.add((key, now));
      if (_taps.where((x) => x.$1 == key).length == 3) ScreenLog.problem('ضغطات متكررة: $key في $screen');
    }
  }

  /// أعمق عنصر بمفتاح نصي تحت نقطة اللمس
  String? _keyAt(Offset p) {
    String? best;
    void visit(Element el) {
      final ro = el.renderObject;
      if (ro is RenderBox && ro.hasSize && ro.attached) {
        final local = ro.globalToLocal(p);
        if (!(local.dx >= 0 && local.dy >= 0 && local.dx <= ro.size.width && local.dy <= ro.size.height)) return;
      }   // غير الصناديق (شرائح القوائم وغيرها) لا نقطعها: العناصر داخل القوائم تحتها، وكل صندوق يفحص حدوده بنفسه
      final k = el.widget.key;
      if (k is ValueKey<String>) best = k.value;
      el.visitChildren(visit);
    }
    try { WidgetsBinding.instance.rootElement?.visitChildren(visit); } catch (_) {}
    return best == null ? null : normKey(best!);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) { log('fg'); } else if (s == AppLifecycleState.paused) { log('bg'); send(); }
  }

  Future<String> _id() async {
    if (_did != null) return _did!;
    try {
      final p = await SharedPreferences.getInstance();
      _did = p.getString('eye_did');
      if (_did == null) { final r = Random.secure(); _did = 'e${List.generate(18, (_) => r.nextInt(36).toRadixString(36)).join()}'; await p.setString('eye_did', _did!); }
    } catch (_) { _did ??= 'e${DateTime.now().millisecondsSinceEpoch}'; }
    return _did!;
  }

  Future<void> send() async {
    if (_buf.isEmpty || !enabled) return;
    final batch = List<Map<String, dynamic>>.from(_buf); _buf.clear();
    try { await Api.post('/api/eye', {'did': await _id(), 'ver': version, 'ev': batch}); } catch (_) { _buf.insertAll(0, batch.take(100)); }
  }
}

/// يسمّي الشاشة من عنوان شريطها بعد رسم أول إطار
class EyeObserver extends NavigatorObserver {
  void _name(Route<dynamic>? r) {
    if (r == null || !Eye.I.active) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final ctx = r is ModalRoute ? (r as ModalRoute).subtreeContext : null;
      if (ctx == null) return;
      String? title;
      void visit(Element el) {
        if (title != null) return;
        final w0 = el.widget;
        if (w0 is AppBar && w0.title is w.Text) { title = (w0.title as w.Text).data; return; }
        el.visitChildren(visit);
      }
      try { (ctx as Element).visitChildren(visit); } catch (_) {}
      Eye.I.setScreen(Eye.screenOf(title).isEmpty ? 'الرئيسية' : Eye.screenOf(title));
    });
  }
  @override void didPush(Route<dynamic> route, Route<dynamic>? previous) => _name(route);
  @override void didPop(Route<dynamic> route, Route<dynamic>? previous) => _name(previous);
}
