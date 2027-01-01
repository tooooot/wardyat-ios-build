import 'dart:async';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'package:web/web.dart' as web;

JSObject? get _n {
  final o = globalContext['dalleniNative'];
  return o == null ? null : o as JSObject;
}

/// إن لم يكن الجسر محمّلاً (فهرس قديم من ذاكرة التطبيق) نحقنه ونمهله
Future<void> _ensureBridge() async {
  if (_n != null) return;
  final done = Completer<void>();
  final s = web.document.createElement('script') as web.HTMLScriptElement;
  s.src = 'native_bridge.js?v=3';
  s.onload = ((web.Event _) => done.complete()).toJS;
  s.onerror = ((web.Event _) => done.complete()).toJS;
  web.document.head!.append(s);
  await done.future.timeout(const Duration(seconds: 5), onTimeout: () {});
}

/// حدث في سجل تشخيص الجهاز (يُرسل للخادم مع بقية أحداث الجهاز)
void nativeDiagNote(String k, String m) {
  try {
    final f = globalContext['dlDiag'];
    if (f != null) (f as JSFunction).callAsFunction(null, k.toJS, m.toJS);
  } catch (_) {}
}

Future<String> nativeDiag() async {
  try {
    await _ensureBridge();
    final n = _n;
    if (n == null) return 'bridge-missing';
    return (n.callMethod<JSString>('diag'.toJS)).toDart;
  } catch (e) {
    return 'diag-error:$e';
  }
}

Future<bool> _call(String m, List<JSAny?> args) async {
  try {
    await _ensureBridge();
    final n = _n;
    if (n == null) return false;
    final r = n.callMethodVarArgs<JSAny?>(m.toJS, args);
    if (r == null) return false;
    final v = await (r as JSPromise<JSAny?>).toDart;
    return v != null && (v as JSBoolean).toDart;
  } catch (_) {
    return false;
  }
}

Future<bool> nativeInitPush(void Function(String token) onToken, void Function(String json) onTap) =>
    _call('initPush', [((JSString t) => onToken(t.toDart)).toJS, ((JSString j) => onTap(j.toDart)).toJS]);

Future<bool> nativeStartTracking(String url, String token) => _call('startTracking', [url.toJS, token.toJS]);

Future<void> nativeStopTracking() async {
  await _call('stopTracking', []);
}

/// جهة اتصال بمنتقي النظام (التطبيق الأصلي فقط): {name, phone} أو null
String lastPickNote = '';

Future<Map<String, String>?> nativePickContact() async {
  lastPickNote = '';
  try {
    await _ensureBridge();
    final n = _n;
    if (n == null) { lastPickNote = 'الجسر غير محمّل'; return null; }
    final r = n.callMethodVarArgs<JSAny?>('pickContact'.toJS, []);
    if (r == null) { lastPickNote = 'المنتقي لم يعد شيئاً'; return null; }
    final o = await (r as JSPromise<JSAny?>).toDart;
    if (o == null) { lastPickNote = 'نتيجة فارغة'; return null; }
    final ob = o as JSObject;
    String s(String k) { final v = ob[k]; return v == null ? '' : (v as JSString).toDart; }
    final name = s('name'), phone = s('phone');
    final err = s('error');
    if (err == 'no_contacts_app') { lastPickNote = 'لا تطبيق جهات اتصال على الجهاز (' + s('handlers') + ')'; return null; }
    if (phone.isEmpty) { lastPickNote = 'لم يُختر رقم (أُلغي الاختيار أو لا رقم للجهة)'; return null; }
    return {'name': name, 'phone': phone};
  } catch (e) {
    lastPickNote = 'خطأ: $e';
    return null;
  }
}

/// دخول Apple بنافذة النظام داخل التطبيق: null = غير متاح (يُستعمل المتصفح)، {'cancelled':'1'} = ألغى، وإلا {id_token, given, family}
Future<Map<String, String>?> nativeAppleSignIn(String nonce) async {
  try {
    await _ensureBridge();
    final n = _n;
    if (n == null) return null;
    final r = n.callMethodVarArgs<JSAny?>('appleSignIn'.toJS, [nonce.toJS]);
    if (r == null) return null;
    final o = await (r as JSPromise<JSAny?>).toDart;
    if (o == null) return null;
    final ob = o as JSObject;
    String s(String k) { final v = ob[k]; return v.isA<JSString>() ? (v as JSString).toDart : ''; }
    if (ob['cancelled'].isA<JSBoolean>()) return {'cancelled': '1'};
    final t = s('id_token');
    return t.isEmpty ? null : {'id_token': t, 'given': s('given'), 'family': s('family')};
  } catch (_) {
    return null;
  }
}

Future<Map<String, String>?> nativeGoogleSignIn(String clientId, String nonce) async {
  try {
    nativeDiagNote('google_dart_start', 'cid=${clientId.length} nonce=${nonce.length}');
    await _ensureBridge();
    final r = _n?.callMethodVarArgs<JSAny?>('googleSignIn'.toJS, [clientId.toJS, nonce.toJS]);
    if (r == null) { nativeDiagNote('google_dart_null', 'bridge=${_n != null}'); return null; }
    final o = await (r as JSPromise<JSAny?>).toDart;
    if (o == null) { nativeDiagNote('google_dart_null', 'result null'); return null; }
    final ob = o as JSObject;
    if (ob['cancelled'].isA<JSBoolean>()) return {'cancelled': '1'};
    final t = ob['id_token'];
    return t.isA<JSString>() ? {'id_token': (t as JSString).toDart} : null;
  } catch (e) {
    nativeDiagNote('google_dart_err', '$e');
    return null;
  }
}

/// يبدأ تسجيل الشاشة بعد إذن أندرويد الحقيقي. القيم: recording | declined | unavailable | error
Future<String> nativeScreenRecStart() async {
  try {
    await _ensureBridge();
    final n = _n;
    if (n == null) return 'unavailable';
    final r = n.callMethod<JSAny?>('screenRecStart'.toJS);
    if (r == null) return 'unavailable';
    final v = await (r as JSPromise<JSAny?>).toDart;
    return v.isA<JSString>() ? (v as JSString).toDart : 'error';
  } catch (_) {
    return 'error';
  }
}

/// يوقف التسجيل ويرفعه من الجهاز مباشرة للخادم
Future<bool> nativeScreenRecStop(String url, String token) async {
  try {
    await _ensureBridge();
    final n = _n;
    if (n == null) return false;
    final r = n.callMethodVarArgs<JSAny?>('screenRecStop'.toJS, [url.toJS, token.toJS]);
    if (r == null) return false;
    final v = await (r as JSPromise<JSAny?>).toDart;
    if (v == null) return false;
    final ob = v as JSObject;
    return ob['ok'].isA<JSBoolean>() && (ob['ok'] as JSBoolean).toDart;
  } catch (_) {
    return false;
  }
}

Future<bool> nativeShareFile(String asset, String text, String phone) async {
  try {
    await _ensureBridge();
    final r = _n?.callMethodVarArgs<JSAny?>('shareFile'.toJS, [asset.toJS, text.toJS, phone.toJS]);
    if (r == null) return false;
    final o = await (r as JSPromise<JSAny?>).toDart;
    return o.isA<JSBoolean>() && (o as JSBoolean).toDart;
  } catch (_) {
    return false;
  }
}

Future<Map<String, String>?> nativeAppInfo() async {
  try {
    await _ensureBridge();
    final r = _n?.callMethodVarArgs<JSAny?>('appInfo'.toJS, []);
    if (r == null) return null;
    final o = await (r as JSPromise<JSAny?>).toDart;
    if (o == null) return null;
    String s(String k) { final v = (o as JSObject)[k]; return v.isA<JSString>() ? (v as JSString).toDart : ''; }
    return {'id': s('id'), 'version': s('version')};
  } catch (_) {
    return null;
  }
}

Future<bool> nativeCanSheet() async {
  try {
    await _ensureBridge();
    final r = _n?.callMethodVarArgs<JSAny?>('canSheet'.toJS, []);
    return r.isA<JSBoolean>() && (r as JSBoolean).toDart;
  } catch (_) {
    return false;
  }
}

Future<bool?> nativeWebAuth(String url) async {
  try {
    final r = _n?.callMethodVarArgs<JSAny?>('webAuth'.toJS, [url.toJS]);
    if (r == null) return null;
    final o = await (r as JSPromise<JSAny?>).toDart;
    if (o == null) return null;
    final v = (o as JSObject)['done'];
    return v.isA<JSBoolean>() ? (v as JSBoolean).toDart : null;
  } catch (_) {
    return null;
  }
}

Future<bool> nativeNotify(String title, String body) => _call('notify', [title.toJS, body.toJS]);

/// رقم الأيقونة للتطبيق المثبّت من المتصفح (PWA) حيث يدعمه؛ يُتجاهل بصمت حيث لا يُدعم
void nativeSetBadge(int n) {
  try {
    final nav = globalContext['navigator'] as JSObject?;
    if (nav == null || !nav.has('setAppBadge')) return;
    n > 0 ? nav.callMethod<JSAny?>('setAppBadge'.toJS, n.toJS) : nav.callMethod<JSAny?>('clearAppBadge'.toJS);
  } catch (_) {}
}

Future<String> nativeInstallReferrer() async {
  try {
    await _ensureBridge();
    final r = _n?.callMethodVarArgs<JSAny?>('installReferrer'.toJS, []);
    if (r == null) return '';
    final o = await (r as JSPromise<JSAny?>).toDart;
    return o.isA<JSString>() ? (o as JSString).toDart : '';
  } catch (_) {
    return '';
  }
}

Future<Map<String, String>> nativeDeviceFp() async {
  try {
    await _ensureBridge();
    final r = _n?.callMethodVarArgs<JSAny?>('deviceFp'.toJS, []);
    if (r == null) return {};
    final o = await (r as JSPromise<JSAny?>).toDart;
    if (o == null) return {};
    final ob = o as JSObject;
    final out = <String, String>{};
    for (final k in ['plat', 'model', 'os', 'scr', 'lang', 'tz']) {
      final v = ob[k];
      if (v.isA<JSString>()) out[k] = (v as JSString).toDart;
    }
    return out;
  } catch (_) {
    return {};
  }
}

Future<String> nativeFullScreen(bool open) async {
  try {
    await _ensureBridge();
    final r = _n?.callMethodVarArgs<JSAny?>('fullScreen'.toJS, [open.toJS]);
    if (r == null) return '';
    final o = await (r as JSPromise<JSAny?>).toDart;
    return o.isA<JSString>() ? (o as JSString).toDart : '';
  } catch (_) {
    return '';
  }
}

/// رابط دعوة وصل والتطبيق يعمل: الجسر يرسل حدث dl-link بدل إعادة تحميل الصفحة (فلا تتكرر شاشة التحميل)
void nativeOnLink(void Function(String path) cb) {
  try {
    web.window.addEventListener('dl-link', ((web.Event e) {
      final d = (e as web.CustomEvent).detail;
      final v = d == null ? null : (d as JSString).toDart;
      if (v != null && v.isNotEmpty) cb(v);
    }).toJS);
    globalContext['__dlLinkAck'] = true.toJS;
  } catch (_) {}
}
