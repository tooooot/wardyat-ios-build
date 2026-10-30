import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api.dart';
import '../main.dart' show session;
import 'login.dart';

/// رابط شخصي وصل من واتساب وفتح التطبيق (/i/ دعوة فني، /j/ مرشَّح): يُحفظ، وبعد الدخول يُربط الحساب به مباشرة بلا أي رمز.
class LinkBinder {
  static const _key = 'pending_link';
  static final _re = RegExp(r'^/([ij])/([a-f0-9]{32})$');
  static String? _pending;
  static bool _asked = false;

  static bool get has => _pending != null;
  static bool valid(String? v) => v != null && _re.hasMatch(v);

  /// من وسيط `?link=` (يضعه جسر التطبيق عند فتح الرابط) أو من المحفوظ سابقاً
  static Future<void> init(String? fromUrl) async {
    SharedPreferences? p;
    try { p = await SharedPreferences.getInstance(); } catch (_) {}
    var v = valid(fromUrl) ? fromUrl : null;
    if (v != null) { try { await p?.setString(_key, v); } catch (_) {} }
    v ??= p?.getString(_key);
    _pending = valid(v) ? v : null;
  }

  static Future<void> _clear() async {
    _pending = null;
    try { (await SharedPreferences.getInstance()).remove(_key); } catch (_) {}
  }

  /// يربط الحساب الحالي بالرابط المحفوظ. يعيد رسالة النجاح، أو null (لا رابط / غير مسجّل / تعذّر مؤقتاً).
  static Future<String?> flush() async {
    final p = _pending;
    if (p == null || !session.loggedIn) return null;
    try {
      final j = await Api.post('/api/link/bind', {'path': p});
      await _clear();
      await session.refresh();
      return (j['message'] ?? 'تم ربط حسابك').toString();
    } on ApiError {
      await _clear();   // رابط غير صالح أو مستخدم: لا نكرره
      return null;
    } catch (_) {
      return null;      // شبكة: نبقيه ونعيد المحاولة لاحقاً
    }
  }

  /// يُستدعى عند كل تغيّر في الجلسة: غير مسجّل ← شاشة الدخول مرة واحدة؛ مسجّل ← الربط
  static Future<void> tick(GlobalKey<NavigatorState> nav, GlobalKey<ScaffoldMessengerState> msg) async {
    if (!has || session.loading || session.offline) return;
    if (!session.loggedIn) {
      if (_asked) return;
      _asked = true;
      final n = nav.currentState;
      if (n != null) await pushLogin(n);
      return;
    }
    final m = await flush();
    if (m != null) msg.currentState?.showSnackBar(SnackBar(content: Text(m)));
  }
}
