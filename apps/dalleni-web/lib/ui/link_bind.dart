import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:flutter/services.dart' show Clipboard, ClipboardData;
import 'package:fanni/i18n/i18n.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api.dart';
import '../main.dart' show session;
import '../native.dart';
import '../screen_log.dart';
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
  /// الرابط المحفوظ ليُرسل مع طلب الدخول (دعوة /l/ فقط)
  static String? get inviteForLogin => _pending != null && RegExp(r'^/l/[a-f0-9]{32}$').hasMatch(_pending!) ? _pending : null;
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
    if (v != null && v == p?.getString(_doneKey)) v = null;   // نفس الرابط رُبط من قبل
    if (v != null) { try { await p?.setString(_key, v); } catch (_) {} }
    v ??= p?.getString(_key);
    _pending = valid(v) ? v : null;
    // مرجع تثبيت Play: رابط الدعوة يحمل رمزها مع التثبيت، فيُربط الحساب بيقين بلا سؤال (مرة واحدة بعد التثبيت)
    if (_pending == null && p != null && p.getString(_refDone) == null) {
      try {
        final ref = await Native.installReferrerFn();
        await p.setString(_refDone, '1');
        final m = RegExp(r'moallem_([ijl])_([a-f0-9]{32})').firstMatch(Uri.decodeComponent(ref));
        if (m != null) {
          _pending = '/${m.group(1)}/${m.group(2)}';
          try { await p.setString(_key, _pending!); } catch (_) {}
          // دخل بحسابه في صفحة الدعوة قبل التثبيت: يدخل التطبيق مباشرة بلا دخول ثانٍ (مرة واحدة خلال 30 دقيقة) — قرار المالك 2026-12-11
          if (Api.token == null && m.group(1) == 'l') {
            try {
              final a = await Api.post('/api/link/auto', {'token': m.group(2)});
              final t = a['token'] as String?;
              if (t != null) { ScreenLog.note('ربط: دخول تلقائي بعد التثبيت'); await session.loginWithToken(t, a['type'] == 'worker' ? 'worker' : 'customer'); }
            } catch (_) {}
          }
        }
      } catch (_) {}
    }
    invited = _pending != null && !_shopQr;
  }

  /// زائر جهازه فتح دعوة قبل دقائق: null لا، '' مدعو، 'apple' أو 'google' ارتبط به فلا تظهر له شاشة العميل
  static final gate = ValueNotifier<String?>(null);
  static Future<void> guestCheck() async {
    if (Api.token != null) return;
    try {
      final fp = await Native.deviceFpFn();
      if (fp['plat'] == null) return;
      final r = await Api.post('/api/link/match', {'fp': fp});
      final b = r['bound'] as String?;
      if (b != null || (r['matches'] as List? ?? []).isNotEmpty) gate.value = b ?? '';
    } catch (_) {}
  }

  /// آيفون: صفحة الدعوة نسخت هويتها (moallem_l_<رمز>) للحافظة. لا نقرؤها تلقائياً (تنبيه إذن مزعج)، بل بلمسة صاحبها على «تابع دعوتي».
  /// يعيد true إن وُجدت هوية دعوة وحُفظت للربط بعد الدخول
  static Future<bool> adoptClipboard() async {
    try {
      final c = await Clipboard.getData(Clipboard.kTextPlain);
      final m = RegExp(r'moallem_([ijl])_([a-f0-9]{32})').firstMatch(c?.text ?? '');
      if (m == null) return false;
      _pending = '/${m.group(1)}/${m.group(2)}';
      invited = true;
      try { await (await SharedPreferences.getInstance()).setString(_key, _pending!); } catch (_) {}
      try { await Clipboard.setData(const ClipboardData(text: '')); } catch (_) {}   // لا تبقى الهوية في الحافظة
      ScreenLog.note('ربط: هوية الدعوة من الحافظة');
      return true;
    } catch (_) {
      return false;
    }
  }

  static const _refDone = 'ref_done';
  static const _dlSkip = 'dl_skip';
  static bool _deferredAsked = false;
  /// للاختبارات
  static void resetDeferred() => _deferredAsked = false;

  /// ربط مؤجّل: هل زار هذا الجهاز صفحة دعوة قبل دقائق؟ يسأل «هل أنت فلان؟» ولا يربط إلا بتأكيد (على طريقة ثبات).
  /// يعيد true إن بدأ ربطاً (بعدها يتولاه flush)
  static Future<bool> deferred(GlobalKey<NavigatorState> nav) async {
    if (_deferredAsked || !session.loggedIn || session.isStaff || session.user?['role'] != 'customer') return false;
    _deferredAsked = true;
    try {
      final p = await SharedPreferences.getInstance();
      final skip = int.tryParse(p.getString(_dlSkip) ?? '') ?? 0;
      if (DateTime.now().millisecondsSinceEpoch - skip < 30 * 60e3) return false;
      final fp = await Native.deviceFpFn();
      if (fp['plat'] == null) return false;
      final r = await Api.post('/api/link/match', {'fp': fp});
      final ms = (r['matches'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      final ctx = nav.currentContext;
      if (ms.isEmpty || ctx == null || !ctx.mounted) return false;
      // الجهاز والشبكة هما اللذان فتحا الدعوة: يبدأ دوره بلا سؤال
      final sure = r['auto'] as String?;
      final pick = sure != null ? ms.firstWhere((m) => m['mid'] == sure) : await showDialog<Map<String, dynamic>?>(
        context: ctx,
        barrierDismissible: false,
        builder: (c) => AlertDialog(
          title: Text(ms.length > 1 ? 'من أنت؟' : 'هل أنت ${ms.first['name']}؟'),
          content: const Text('وجدنا دعوة أُرسلت إلى جوالك قبل قليل.'),
          actions: [
            for (final m in ms) FilledButton(key: Key('dl_yes_${m['mid']}'), onPressed: () => Navigator.pop(c, m), child: Text(ms.length > 1 ? '${m['name']}' : 'نعم، أنا ${m['name']}')),
            TextButton(key: const Key('dl_no'), onPressed: () => Navigator.pop(c), child: const Text('لست أنا')),
          ],
        ),
      );
      if (pick == null) { await p.setString(_dlSkip, '${DateTime.now().millisecondsSinceEpoch}'); return false; }
      final c = await Api.post('/api/link/claim', {'mid': pick['mid']});
      final tok = '${c['token']}';
      if (!RegExp(r'^[a-f0-9]{32}$').hasMatch(tok)) return false;
      _pending = '/l/$tok';
      invited = true;
      try { await p.setString(_key, _pending!); } catch (_) {}
      return true;
    } catch (_) {
      return false;
    }
  }

  static String? _adoptMsg;
  static String? _adoptType;

  /// المسار الموحَّد: الخادم ربط الدعوة داخل طلب الدخول نفسه وأعاد النتيجة مع رمز الجلسة.
  /// ناجح ← يُعتمد ولا يُرسل طلب ربط ثانٍ. فاشل ← يبقى الرابط محفوظاً فيُعاد الربط بعد الدخول ويُظهر السبب كالمعتاد.
  static Future<void> adopt(Map b) async {
    if (_pending == null || b['ok'] != true) return;
    _lastBound = _pending;
    _adoptType = '${b['type']}';
    if (b['setup'] != null) { setup = Map<String, dynamic>.from(b['setup'] as Map); } else { _adoptMsg = '${b['message'] ?? 'تم ربط حسابك'}'; }
    await _clear();
  }

  /// بعد نجاح الدخول بنتيجة ربط جاهزة
  static void afterLogin() { if (_adoptType != null) { session.openPartner(shop: _adoptType == 'shop'); _adoptType = null; } }

  static const _doneKey = 'done_link';

  static Future<void> _clear() async {
    final was = _pending;
    _pending = null;
    try {
      final sp = await SharedPreferences.getInstance();
      // الرابط الذي انتهى ربطه يُنسى مرة واحدة فقط: إعادة تحميل الصفحة بنفس عنوان الدعوة لا تربط ثانية
      if (was != null) await sp.setString(_doneKey, was);
      await sp.remove(_key);
    } catch (_) {}
  }

  /// يربط الحساب الحالي بالرابط المحفوظ. يعيد رسالة النجاح، أو null (لا رابط / غير مسجّل / تعذّر مؤقتاً).
  static bool _flushing = false;
  static bool get busy => _flushing;
  /// يتغيّر أثناء الربط ليُعاد بناء الصفحة الرئيسية
  static final binding = ValueNotifier<bool>(false);
  /// مسجّل الدخول ورابط دعوته قيد الربط: تُعرض شاشة انتظار بدل الرئيسية (حتى ست محاولات ثم نتركه للمستخدم)
  static bool get waiting => session.loggedIn && invited && (has || binding.value || setup != null) && _retries < 6;

  /// سطر تعريف الدعوة لشاشة الدخول («دعاك فلان لتنضم محلاً»)؛ بلا تسجيل دخول. null إن لم يتوفر
  static Future<String?> peek() async {
    final p = _pending; final m = p == null ? null : RegExp(r'^/l/([a-f0-9]{32})$').firstMatch(p);
    if (m == null) return null;
    try {
      final j = await Api.get('/api/link/peek/${m[1]}');
      final by = '${j['by'] ?? ''}'.trim(); final t = '${j['typeName'] ?? ''}'.trim();
      if (by.isEmpty || t.isEmpty) return null;
      return 'دعاك $by لتنضم إلى معلم: $t';
    } catch (_) {
      return null;
    }
  }
  static Future<String?> flush() async {
    final p = _pending;
    if (p == null || !session.loggedIn || _flushing) return null;
    _flushing = true;
    binding.value = true;
    try {
      return await _flushOnce(p);
    } finally {
      _flushing = false;
      binding.value = false;
    }
  }

  static Future<String?> _flushOnce(String p) async {
    ScreenLog.note('ربط: إرسال $p');
    try {
      final j = await Api.post('/api/link/bind', {'path': p});
      ScreenLog.note('ربط: نجح type=${j['type']}');
      _lastBound = p;
      await _clear();
      await session.refresh();
      if (!p.startsWith('/q/')) session.openPartner(shop: j['type'] == 'shop');
      if (j['setup'] != null) {
        setup = Map<String, dynamic>.from(j['setup']);
        return '';
      }
      return (j['message'] ?? 'تم ربط حسابك').toString();
    } on ApiError catch (e) {
      ScreenLog.note('ربط: رُفض ${e.message}');
      await _clear();   // رابط غير صالح أو مستخدم: لا نكرره
      return p.startsWith('/l/') || p.startsWith('/q/') ? e.message : null;   // دعوة الواتساب: يعرف سبب التعذّر
    } catch (e) {
      ScreenLog.note('ربط: تعثّر مؤقت $e');
      return null;      // شبكة: نبقيه ونعيد المحاولة لاحقاً
    }
  }

  /// عند الإقلاع من رابط: لا نعتمد على إطار قادم قد لا يأتي؛ نعيد المحاولة حتى يجهز المنقّل وتنتهي قراءة الجلسة
  /// رابط دعوة وصل والتطبيق يعمل: نعتمده ونربط بلا إعادة تحميل
  static Future<void> accept(String path, GlobalKey<NavigatorState> nav, GlobalKey<ScaffoldMessengerState> msg) async {
    if (!valid(path) || path == _pending || path == _lastBound) return;
    _pending = path;
    invited = !_shopQr;
    _asked = false;
    _retries = 0;
    try { await (await SharedPreferences.getInstance()).setString(_key, path); } catch (_) {}
    await tick(nav, msg);
  }

  static Timer? _timer;
  static void start(GlobalKey<NavigatorState> nav, GlobalKey<ScaffoldMessengerState> msg) {
    _timer?.cancel();
    Native.onLinkFn((p) => accept(p, nav, msg));
    try {
      // عاد للتطبيق بعد أن ضغط رابط دعوته في المتصفح: افحص من جديد
      _life ??= AppLifecycleListener(onResume: () {
        _deferredAsked = false;
        guestCheck();
        if (session.loggedIn) session.refresh().catchError((_) {});
        tick(nav, msg);
      });
    } catch (_) {}
    var n = 0;
    _timer = Timer.periodic(const Duration(milliseconds: 400), (t) {
      if (++n > 150) {
        t.cancel();
      } else if (!session.loading && !session.offline && nav.currentState != null) {
        t.cancel();
        tick(nav, msg);
      }
    });
  }

  /// يُستدعى عند كل تغيّر في الجلسة: غير مسجّل ← شاشة الدخول مرة واحدة؛ مسجّل ← الربط
  static AppLifecycleListener? _life;
  static int _retries = 0;
  static String? _askedPending;
  static String? _lastBound;   // آخر رابط رُبط في هذه الجلسة: الخادم يعيده كـ«رابط معلّق» حتى يكتمل التسجيل فلا نربطه ثانية
  static Future<void> tick(GlobalKey<NavigatorState> nav, GlobalKey<ScaffoldMessengerState> msg) async {
    if (has) ScreenLog.note('ربط: tick pending=$_pending loggedIn=${session.loggedIn} loading=${session.loading} offline=${session.offline}');
    if (session.loading || session.offline) return;
    // دوره الجديد ينقصه إكمال (بدّله المالك): تُفتح صفحته مرة واحدة
    final pl = session.user?['pendingLink'] as String?;
    if (!has && session.loggedIn && pl != null && valid(pl) && _askedPending != pl && pl != _lastBound && setup == null) {
      _askedPending = pl;
      _pending = pl;
    }
    if (!has) {
      if (session.loggedIn && setup != null) {
        final s0 = setup!; setup = null;
        nav.currentState?.push(MaterialPageRoute<void>(builder: (_) => InviteSetupScreen(setup: s0)));
        return;
      }
      if (session.loggedIn && _adoptMsg != null) { final m0 = _adoptMsg!; _adoptMsg = null; msg.currentState?.showSnackBar(SnackBar(content: Text(m0), duration: const Duration(seconds: 6))); return; }
      if (await deferred(nav)) await tick(nav, msg);
      return;
    }
    if (!session.loggedIn) {
      if (_shopQr) return;
      final n = nav.currentState;
      if (_asked || n == null) return;
      _asked = true;
      await pushLogin(n);
      return;
    }
    final m = await flush();
    // لم يتم الربط ولا يزال الرابط محفوظاً (تعثّر مؤقت): نعيد المحاولة بضع مرات بدل أن يبقى معلّقاً بصمت
    if (m == null && has && session.loggedIn && !_flushing && _retries < 6) {
      _retries++;
      ScreenLog.note('ربط: لم يكتمل، إعادة المحاولة $_retries');
      Timer(const Duration(seconds: 3), () => tick(nav, msg));
    } else if (m != null) {
      _retries = 0;
    }
    final s = setup;
    if (s != null) {
      setup = null;
      nav.currentState?.push(MaterialPageRoute<void>(builder: (_) => InviteSetupScreen(setup: s)));
    } else if (m != null && m.isNotEmpty) {
      msg.currentState?.showSnackBar(SnackBar(content: Text(m), duration: const Duration(seconds: 6)));
    }
  }
}
