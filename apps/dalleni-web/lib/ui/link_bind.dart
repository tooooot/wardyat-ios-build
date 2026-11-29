import 'dart:async';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api.dart';
import '../main.dart' show session;
import 'login.dart';
import 'net/setup.dart';

/// رابط فتح التطبيق: دعوة واتساب (/l/ /i/ /j/) أو باركود محل (/q/): يُحفظ، وبعد الدخول يُربط الحساب به مباشرة بلا أي رمز.
class LinkBinder {
  static const _key = 'pending_link';
  static final _re = RegExp(r'^(/[ijl]/[a-f0-9]{32}|/q/[A-Za-z0-9]{4,8})$');
  /// باركود محل: لا يفرض دخولاً (التصفح مفتوح)، ويُربط عند أول دخول
  static bool get _shopQr => _pending?.startsWith('/q/') ?? false;
  static String? _pending;
  static bool _asked = false;

  static bool get has => _pending != null;
  /// أُقلع التطبيق من رابط دعوة (يبقى صحيحاً حتى بعد الربط)
  static bool invited = false;
  /// بيانات تنقص المربوط حديثاً (محل أو فني): تُفتح صفحتها بعد الربط
  static Map<String, dynamic>? setup;
  static bool valid(String? v) => v != null && _re.hasMatch(v);

  /// من وسيط `?link=` (يضعه جسر التطبيق عند فتح الرابط) أو من المحفوظ سابقاً
  static Future<void> init(String? fromUrl) async {
    SharedPreferences? p;
    try { p = await SharedPreferences.getInstance(); } catch (_) {}
    var v = valid(fromUrl) ? fromUrl : null;
    if (v != null) { try { await p?.setString(_key, v); } catch (_) {} }
    v ??= p?.getString(_key);
    _pending = valid(v) ? v : null;
    invited = _pending != null && !_shopQr;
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
      if (!p.startsWith('/q/')) session.openPartner();
      if (j['setup'] != null) {
        setup = Map<String, dynamic>.from(j['setup']);
        return '';
      }
      return (j['message'] ?? 'تم ربط حسابك').toString();
    } on ApiError catch (e) {
      await _clear();   // رابط غير صالح أو مستخدم: لا نكرره
      return p.startsWith('/l/') || p.startsWith('/q/') ? e.message : null;   // دعوة الواتساب: يعرف سبب التعذّر
    } catch (_) {
      return null;      // شبكة: نبقيه ونعيد المحاولة لاحقاً
    }
  }

  /// عند الإقلاع من رابط: لا نعتمد على إطار قادم قد لا يأتي؛ نعيد المحاولة حتى يجهز المنقّل وتنتهي قراءة الجلسة
  static Timer? _timer;
  static void start(GlobalKey<NavigatorState> nav, GlobalKey<ScaffoldMessengerState> msg) {
    _timer?.cancel();
    if (!has) return;
    var n = 0;
    _timer = Timer.periodic(const Duration(milliseconds: 400), (t) {
      if (!has || ++n > 150) {
        t.cancel();
      } else if (!session.loading && !session.offline && nav.currentState != null) {
        t.cancel();
        tick(nav, msg);
      }
    });
  }

  /// يُستدعى عند كل تغيّر في الجلسة: غير مسجّل ← شاشة الدخول مرة واحدة؛ مسجّل ← الربط
  static Future<void> tick(GlobalKey<NavigatorState> nav, GlobalKey<ScaffoldMessengerState> msg) async {
    if (!has || session.loading || session.offline) return;
    if (!session.loggedIn) {
      if (_shopQr) return;
      final n = nav.currentState;
      if (_asked || n == null) return;
      _asked = true;
      await pushLogin(n);
      return;
    }
    final m = await flush();
    final s = setup;
    if (s != null) {
      setup = null;
      nav.currentState?.push(MaterialPageRoute<void>(builder: (_) => InviteSetupScreen(setup: s)));
    } else if (m != null && m.isNotEmpty) {
      msg.currentState?.showSnackBar(SnackBar(content: Text(m), duration: const Duration(seconds: 6)));
    }
  }
}
