import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'package:web/web.dart' as web;

abstract class RtHandle {
  void close();
}

class _EsHandle implements RtHandle {
  final web.EventSource es;
  _EsHandle(this.es);
  @override
  void close() => es.close();
}

const _types = ['hello', 'request', 'newRequest', 'assigned', 'requestClosed', 'workerLocation', 'alerts', 'convo', 'chat', 'chase', 'chaseEnd', 'money'];

/// EventSource: يعيد الاتصال تلقائياً عند الانقطاع؛ نحن نعيد التذكرة عند الخطأ ليُفتح اتصال جديد.
RtHandle rtOpen(String url, void Function(String type, String data) onEvent, void Function() onOpen, void Function() onError) {
  final es = web.EventSource(url);
  es.onopen = ((web.Event _) => onOpen()).toJS;
  es.onerror = ((web.Event _) => onError()).toJS;
  for (final t in _types) {
    es.addEventListener(t, ((web.Event e) => onEvent(t, ((e as web.MessageEvent).data as JSString).toDart)).toJS);
  }
  return _EsHandle(es);
}

web.AudioContext? _ctx;

/// نغمة تنبيه قصيرة (تعمل بعد أول تفاعل للمستخدم مع الصفحة وفق سياسة المتصفح).
Future<void> rtBeep() async {
  try {
    _ctx ??= web.AudioContext();
    final c = _ctx!;
    if (c.state == 'suspended') { try { await c.resume().toDart; } catch (_) {} }
    for (var i = 0; i < 2; i++) {
      final o = c.createOscillator();
      final g = c.createGain();
      o.connect(g);
      g.connect(c.destination);
      o.frequency.value = i == 0 ? 880 : 1175;
      g.gain.value = 0.18;
      final t = c.currentTime + i * 0.22;
      o.start(t);
      o.stop(t + 0.18);
    }
  } catch (_) {}
}

void rtVibrate() {
  try {
    web.window.navigator.vibrate([200.toJS, 100.toJS, 200.toJS].toJS);
  } catch (_) {}
}

JSObject? _lock;

/// يبقي الشاشة مضاءة ما دام الفني «متصل» حتى لا يتجمّد استقبال الطلبات.
void rtWakeLock(bool on) {
  try {
    final nav = globalContext['navigator'] as JSObject;
    final wl = nav['wakeLock'];
    if (wl == null) return;
    if (on && _lock == null) {
      final p = (wl as JSObject).callMethod<JSPromise>('request'.toJS, 'screen'.toJS);
      p.toDart.then((s) => _lock = s as JSObject, onError: (_) {});
    } else if (!on && _lock != null) {
      _lock!.callMethod('release'.toJS);
      _lock = null;
    }
  } catch (_) {}
}
