import 'dart:async';
import 'dart:convert';
import 'package:flutter/widgets.dart' show AppLifecycleListener;
import 'api.dart';
import 'rt_stub.dart' if (dart.library.js_interop) 'rt_web.dart' as t;

class RtEvent {
  final String type;
  final Map<String, dynamic> data;
  const RtEvent(this.type, this.data);
}

/// قناة الدفع اللحظي: طلبات جديدة، عروض، قبول، حالة، موقع الفني، تنبيهات الموظف، محادثات.
/// تتصل بتذكرة قصيرة العمر، وتعيد الاتصال تلقائياً. تبقى الشاشات تستطلع ببطء كاحتياط.
class Realtime {
  static final StreamController<RtEvent> _c = StreamController<RtEvent>.broadcast();
  static Stream<RtEvent> get events => _c.stream;
  static bool connected = false;
  static final StreamController<bool> _state = StreamController<bool>.broadcast();
  static Stream<bool> get connection => _state.stream;

  /// قابل للاستبدال في الاختبارات
  static t.RtHandle Function(String url, void Function(String, String) onEvent, void Function() onOpen, void Function() onError) opener = t.rtOpen;
  static Future<void> Function() beepFn = t.rtBeep;
  static void Function() vibrateFn = t.rtVibrate;
  static void Function(bool) wakeFn = t.rtWakeLock;
  static Duration retry = const Duration(seconds: 3);

  static t.RtHandle? _h;
  static Timer? _retry;
  static bool _want = false;
  static int _gen = 0;

  static int _fails = 0;
  static AppLifecycleListener? _life;

  /// مهلة إعادة المحاولة: تتضاعف مع تكرار الفشل حتى ٦٠ ثانية، فلا تتكرر كل ٣ ثوانٍ والتطبيق في الخلفية
  static Duration delayFor(int fails) {
    final d = retry * (1 << (fails > 5 ? 5 : fails));
    return d > const Duration(seconds: 60) ? const Duration(seconds: 60) : d;
  }

  static void start() {
    if (_want) return;
    _want = true;
    _fails = 0;
    try {
      // العودة للتطبيق: اتصل فوراً ولا تنتظر المهلة
      _life ??= AppLifecycleListener(onResume: () {
        if (!_want || connected) return;
        _fails = 0;
        _retry?.cancel();
        _connect();
      });
    } catch (_) {}
    _connect();
  }

  static void stop() {
    _want = false;
    _gen++;
    _retry?.cancel();
    _h?.close();
    _h = null;
    _setConn(false);
  }

  static void _setConn(bool v) {
    if (connected == v) return;
    connected = v;
    _state.add(v);
  }

  static Future<void> _connect() async {
    if (!_want || Api.token == null) return;
    final gen = ++_gen;
    _h?.close();
    try {
      final j = await Api.post('/api/stream/ticket');
      if (!_want || gen != _gen) return;
      _h = opener('${Api.base}/api/stream?t=${j['ticket']}', _onEvent, () { _fails = 0; _setConn(true); }, () {
        if (gen != _gen) return;
        _setConn(false);
        _h?.close();
        _h = null;
        _later();
      });
    } catch (_) {
      _setConn(false);
      _later();
    }
  }

  static void _later() {
    if (!_want) return;
    _retry?.cancel();
    _retry = Timer(delayFor(_fails++), _connect);
  }

  static void _onEvent(String type, String data) {
    try {
      inject(RtEvent(type, Map<String, dynamic>.from(jsonDecode(data) as Map)));
    } catch (_) {}
  }

  /// دفع حدث مباشرة (للاختبارات أو لمصدر آخر)
  static void inject(RtEvent e) {
    if (e.type == 'hello') _setConn(true);
    _c.add(e);
  }

  static Future<void> alert() async {
    vibrateFn();
    await beepFn();
  }

  static void keepAwake(bool on) => wakeFn(on);
}
