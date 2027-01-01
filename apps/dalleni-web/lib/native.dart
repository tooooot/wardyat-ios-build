import 'dart:convert';
import 'api.dart';
import 'realtime.dart';
import 'native_stub.dart' if (dart.library.js_interop) 'native_web.dart' as n;

/// ما يتطلب التطبيق الأصلي: تسجيل جهاز الإشعارات ونقر الإشعار والتتبع بالخلفية.
class Native {
  /// رقم الأيقونة = ما ينتظر الموظف (الخادم يدفع الرقم نفسه للجوال الأصلي مع الإشعارات)
  static void setBadge(int c) { try { n.nativeSetBadge(c); } catch (_) {} }
  /// سطر في سجل تشخيص الجهاز (صفحة التشخيص عند الإدارة)
  static void note(String k, String m) { try { n.nativeDiagNote(k, m); } catch (_) {} }
  static String? _token;
  static String? _lastDiag;
  static bool tracking = false;

  /// قابلة للاستبدال في الاختبارات
  static Future<bool> Function(void Function(String), void Function(String)) initFn = n.nativeInitPush;
  static Future<bool> Function(String, String) startFn = n.nativeStartTracking;
  static Future<void> Function() stopFn = n.nativeStopTracking;
  static Future<String> Function() diagFn = n.nativeDiag;
  static Future<bool> Function(String, String) notifyFn = n.nativeNotify;
  static void Function(void Function(String)) onLinkFn = n.nativeOnLink;
  /// جهة اتصال من الجوال بمنتقي النظام (null خارج التطبيق الأصلي أو عند الإلغاء)
  static Future<Map<String, String>?> Function() pickContactFn = n.nativePickContact;
  /// سبب عدم عودة جهة اتصال (لتُعرض للمستخدم فيُبلّغ بها)
  static String get pickNote => n.lastPickNote;
  /// دخول Apple الأصلي داخل التطبيق (iOS): null = غير متاح فيُستعمل المتصفح
  static Future<Map<String, String>?> Function(String nonce) appleFn = n.nativeAppleSignIn;
  static Future<Map<String, String>?> Function() appInfoFn = n.nativeAppInfo;
  /// تسجيل شاشة برضا: نافذة أندرويد نفسها تطلب الإذن ولا يملك التطبيق تجاوزها
  static Future<String> Function() screenRecStartFn = n.nativeScreenRecStart;
  static Future<bool> Function(String, String) screenRecStopFn = n.nativeScreenRecStop;
  static bool recording = false;
  /// recording | declined | unavailable | error
  static Future<String> screenRecStart() async {
    final r = await screenRecStartFn();
    recording = r == 'recording';
    return r;
  }
  /// يوقف ويرفع؛ يعيد نجاح الرفع
  static Future<bool> screenRecStop() async {
    recording = false;
    final tk = Api.token;
    if (tk == null) return false;
    return screenRecStopFn('${Api.base}/api/me/screenrec', tk);
  }
  /// يرفق ملفاً من التطبيق في واتساب. false = غير متاح
  static Future<bool> Function(String asset, String text, String phone) shareFileFn = n.nativeShareFile;
  /// مرجع تثبيت Play (أندرويد): النص الخام، فيه moallem_l_<رمز الدعوة> إن جاء من رابط دعوة
  static Future<String> Function() installReferrerFn = n.nativeInstallReferrer;
  /// إذن الشاشة الكاملة لتنبيه الملاحقة: 'granted' أو 'denied'، و'' حين لا يلزم (ويب، آيفون، نسخة قديمة)؛ open=true يفتح صفحة الإذن
  static Future<String> Function(bool open) fullScreenFn = n.nativeFullScreen;
  /// مواصفات الجهاز العامة للربط المؤجّل (بلا عنوان شبكة)
  static Future<Map<String, String>> Function() deviceFpFn = n.nativeDeviceFp;
  /// دخول Google الأصلي (أندرويد): null = غير متاح، {'cancelled':'1'} = ألغى، وإلا {id_token}
  static Future<Map<String, String>?> Function(String clientId, String nonce) googleFn = n.nativeGoogleSignIn;
  /// هل تتوفر نافذة دخول داخل التطبيق (iOS)
  static Future<bool> Function() canSheetFn = n.nativeCanSheet;
  /// null = تعذّرت (يُستعمل المتصفح)، true = اكتملت، false = أغلقها المستخدم
  static Future<bool?> Function(String url) sheetFn = n.nativeWebAuth;

  /// إشعار محلي بصوت واهتزاز في شريط الإشعارات (والتطبيق مفتوح)
  static Future<void> notify(String title, String body) async {
    bool ok = false;
    try { ok = await notifyFn(title, body); } catch (_) {}
    try { await Api.post('/api/me/diag', {'ok': ok, 'log': 'notify-result=$ok | ${await diagFn()}'}); } catch (_) {}   // يُبلَّغ الخادم بنتيجة كل إشعار محلي لتشخيص غيابه
  }

  static Future<void> initPush() async {
    final ok = await initFn((t) async {
      _token = t;
      try { await Api.post('/api/me/device', {'token': t, 'platform': 'android'}); } catch (_) {}
    }, (json) {
      try { Realtime.inject(RtEvent('open', Map<String, dynamic>.from(jsonDecode(json) as Map))); } catch (_) {}
    });
    // تقرير تشخيصي للخادم: لماذا سُجّل الجهاز أو لم يُسجَّل
    final log = await diagFn();
    if (log != _lastDiag) {                      // لا نكرر نفس التقرير مع كل تحديث للجلسة
      _lastDiag = log;
      try { await Api.post('/api/me/diag', {'ok': ok, 'log': log}); } catch (_) {}
    }
  }

  static Future<void> forget() async {
    await stopTracking();
    final t = _token;
    _token = null;
    if (t != null) { try { await Api.post('/api/me/device', {'token': t, 'remove': true}); } catch (_) {} }
  }

  static Future<void> startTracking() async {
    final tk = Api.token;
    if (tracking || tk == null) return;
    tracking = await startFn('${Api.base}/api/worker/online', tk);
  }

  static Future<void> stopTracking() async {
    if (!tracking) return;
    tracking = false;
    await stopFn();
  }
}
