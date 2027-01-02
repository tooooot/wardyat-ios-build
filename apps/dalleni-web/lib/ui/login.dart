import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:flutter/foundation.dart' show defaultTargetPlatform, TargetPlatform;
import 'package:fanni/i18n/i18n.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api.dart';
import '../main.dart';
import '../native.dart';
import '../screen_log.dart';
import 'env_stub.dart' if (dart.library.js_interop) 'env_web.dart';
import 'google_logo.dart';
import 'link_bind.dart';

/// للاختبارات فقط: يحاكي تشغيل الواجهة داخل غلاف التطبيق
bool? debugInApp;

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> with WidgetsBindingObserver {
  final _phone = TextEditingController();
  final _code = TextEditingController();
  bool _sent = false, _busy = false;
  String? _err, _devCode;
  late String _role = Uri.base.queryParameters['role'] == 'worker' || (Uri.base.queryParameters['invite'] ?? '').isNotEmpty ? 'worker' : 'customer';
  List<String> _providers = [];
  String? _peek;
  bool _googleNative = false;
  bool _appleNative = false;   // نافذة Apple الأصلية: مطفأة حتى يثبت نجاحها (كانت تفشل err-1000 في 154/155)؛ الافتراضي نافذة الدخول داخل التطبيق كما في 149
  bool _devMode = false, _review = false, _waiting = false, _cancel = false, _showReview = false;
  int _taps = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final inv = Uri.base.queryParameters['invite'];
    if (inv != null && inv.isNotEmpty) SharedPreferences.getInstance().then((p) => p.setString('pending_invite', inv)).catchError((_) => false);   // رابط دعوة المشرف يُحفظ ليصمد أمام الخروج إلى المتصفح للدخول
    _resume();
    LinkBinder.peek().then((t) { if (mounted && t != null) setState(() => _peek = t); });
    Api.get('/api/auth/providers').then((j) {
      if (mounted) setState(() { _googleNative = j['googleNative'] == true; _appleNative = j['appleNative'] == true; _providers = (j['providers'] as List).cast<String>(); _devMode = j['dev'] == true || j['review'] == true; _review = j['review'] == true && j['dev'] != true; });
    }).catchError((_) {});
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _cancel = true;
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _resume();
  }

  /// يكمل دخولاً معلّقاً: رمز التسليم من الرابط (?h=) أو المحفوظ قبل مغادرة التطبيق إلى المتصفح.
  Future<void> _resume() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final h = Uri.base.queryParameters['h'] ?? prefs.getString('pending_h');
      if (h == null || h.isEmpty) return;
      final r = await Api.get('/api/auth/poll?h=$h');
      if (r['status'] == 'ok') {
        final role = prefs.getString('pending_role') ?? _role;
        await prefs.remove('pending_h');
        final b = r['bound']; if (b is Map) await LinkBinder.adopt(b);
        await session.loginWithToken(r['token'], role);
        LinkBinder.afterLogin();
      } else if (r['status'] == 'unknown') {
        await prefs.remove('pending_h');
      }
    } catch (_) {}
  }

  /// داخل التطبيق: زرّ واحد بحسب الجهاز (آيفون Apple، أندرويد Google) كما في التطبيقات الحديثة؛ خارجه كلاهما
  bool _showProv(String p) {
    if (!_providers.contains(p)) return false;
    final g = LinkBinder.gate.value;
    if (g != null && g != p) return false;
    if (inCapacitor) {
      final own = defaultTargetPlatform == TargetPlatform.iOS ? 'apple' : defaultTargetPlatform == TargetPlatform.android ? 'google' : null;
      if (own != null && own != p && _providers.contains(own) && g == null) return false;
    }
    return true;
  }

  /// دخول ناجح: إن جاءت معه نتيجة ربط الدعوة تُعتمد قبل فتح الجلسة
  Future<void> _enter(Map r) async {
    final b = r['bound'];
    if (b is Map) await LinkBinder.adopt(b);
    await session.loginWithToken(r['token'], _role);
    LinkBinder.afterLogin();
  }

  Future<void> _social(String provider) async {
    setState(() { _err = null; _waiting = true; _cancel = false; });
    try {
      // قانون المالك: لا دخول من الويب ولا من متصفح خارجي. الدخول من التطبيق فقط.
      if (!(debugInApp ?? inCapacitor)) { if (mounted) setState(() => _err = 'الدخول من تطبيق معلم فقط. حمّله من المتجر ثم افتحه.'); return; }
      final sheet = await Native.canSheetFn();
      Native.note('login_social', '$provider googleNative=$_googleNative sheet=$sheet invite=${LinkBinder.inviteForLogin != null}');
      final j = await Api.post('/api/auth/start', {'provider': provider, if (LinkBinder.inviteForLogin != null) 'invite': LinkBinder.inviteForLogin, if (sheet) 'sheet': true, if (ScreenLog.active) 'pkg': ScreenLog.testPackage});
      if (provider == 'google' && _googleNative) {
        // أندرويد: قائمة حسابات Google فوق التطبيق بلا متصفح
        final q = Uri.tryParse(j['url'] as String)?.queryParameters ?? const {};
        final nat = await Native.googleFn(q['client_id'] ?? '', q['nonce'] ?? '');
        if (nat != null) {
          if (nat['cancelled'] == '1') { if (mounted) setState(() => _err = 'لم يكتمل الدخول بحساب Google. حاول مرة أخرى.'); return; }
          await Api.post('/auth/google/callback', {'state': q['state'], 'id_token': nat['id_token']});
          final r = await Api.get('/api/auth/poll?h=${j['handoff']}');
          if (r['status'] == 'ok') { await _enter(r); return; }
          if (mounted) setState(() => _err = 'لم يكتمل الدخول. حاول مرة أخرى.');
          return;
        }
      }
      Native.note('login_after_google', 'provider=$provider googleNative=$_googleNative');
      if (provider == 'apple' && _appleNative) {
        // داخل تطبيق iOS: نافذة Apple الأصلية بلا متصفح؛ وإن لم تتوفر نكمل بالمسار القديم
        final nonce = Uri.tryParse(j['url'] as String)?.queryParameters['nonce'] ?? '';
        final nat = await Native.appleFn(nonce);
        if (nat != null) {
          if (nat['cancelled'] == '1') return;
          final name = [nat['given'], nat['family']].where((x) => x != null && x.isNotEmpty).join(' ');
          await Api.post('/auth/apple/callback', {
            'state': Uri.tryParse(j['url'] as String)?.queryParameters['state'],
            'id_token': nat['id_token'],
            if (name.isNotEmpty) 'user': jsonEncode({'name': {'firstName': nat['given'], 'lastName': nat['family']}}),
          });
          final r = await Api.get('/api/auth/poll?h=${j['handoff']}');
          if (r['status'] == 'ok') { await _enter(r); return; }
          if (mounted) setState(() => _err = 'لم يكتمل الدخول. حاول مرة أخرى.');
          return;
        }
      }
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('pending_h', j['handoff']);
        await prefs.setString('pending_role', _role);
      } catch (_) {}
      final inApp = sheet ? await Native.sheetFn(j['url'] as String) : null;
      if (inApp == false) {
        // أغلق النافذة: لا نبقيه على «جارٍ الدخول»
        final r = await Api.get('/api/auth/poll?h=${j['handoff']}');
        if (r['status'] == 'ok') await _enter(r);
        return;
      }
      if (inApp == null) {
        // لا نخرج إلى متصفح خارجي أبداً: نبقيه في التطبيق مع رسالة واضحة
        try { await (await SharedPreferences.getInstance()).remove('pending_h'); } catch (_) {}
        if (mounted) setState(() => _err = 'تعذّر فتح نافذة الدخول داخل التطبيق. أغلق التطبيق وافتحه من جديد، أو حدّثه من المتجر.');
        return;
      }
      for (var i = 0; i < 150 && !_cancel; i++) {
        await Future.delayed(const Duration(seconds: 2));
        final r = await Api.get('/api/auth/poll?h=${j['handoff']}');
        if (r['status'] == 'ok') {
          try { await (await SharedPreferences.getInstance()).remove('pending_h'); } catch (_) {}
          await _enter(r);
          return;
        }
        if (r['status'] == 'unknown') break;
      }
      if (mounted && !_cancel) setState(() => _err = 'لم يكتمل الدخول. حاول مرة أخرى.');
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    } catch (_) {
      if (mounted) setState(() => _err = 'تعذّر إكمال الدخول. أعد المحاولة.');
    } finally {
      if (mounted) setState(() => _waiting = false);
    }
  }

  Future<void> _run(Future<void> Function() f) async {
    setState(() { _busy = true; _err = null; });
    try {
      await f();
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _otp() => _run(() async {
        final j = await Api.post('/api/auth/otp', {'phone': _phone.text});
        setState(() { _sent = true; _devCode = j['devCode']?.toString(); });
      });

  Future<void> _verify() => _run(() => session.login(_phone.text, _code.text.trim(), _role));

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                GestureDetector(
                  key: const Key('brand_logo_tap'),
                  onTap: () { if (++_taps >= 5 && _review && !_showReview) setState(() => _showReview = true); },   // خمس ضغطات على الشعار تفتح دخول المراجعة (لا يراه المستخدم العادي)
                  child: Center(child: ClipRRect(borderRadius: BorderRadius.circular(22), child: Image.asset('assets/brand/logo.png', key: const Key('brand_logo'), width: 84, height: 84, semanticLabel: 'معلم'))),
                ),
                const SizedBox(height: 14),
                Text(LinkBinder.gate.value != null || (LinkBinder.invited && LinkBinder.has) ? 'ادخل لتفعيل دعوتك' : 'سجّل دخولك', textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                if (_peek != null && LinkBinder.has) Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(_peek!, key: const Key('invite_peek'), textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
                ),
                const SizedBox(height: 22),
                // آيفون: الدعوة تسافر في الحافظة (صفحة الدعوة نسختها). لمسة واحدة وإذن النظام الرسمي، لا أكواد تُكتب
                if (!_waiting && !LinkBinder.has && inCapacitor && defaultTargetPlatform == TargetPlatform.iOS) ...[
                  TextButton.icon(
                    key: const Key('paste_invite'),
                    icon: const Icon(Icons.content_paste_go, size: 20),
                    label: const Text('جاءتني دعوة؟ تابعها'),
                    onPressed: () async {
                      final ok = await LinkBinder.adoptClipboard();
                      if (!mounted) return;
                      if (ok) { setState(() {}); } else { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('لم نجد دعوة. افتح رابط الدعوة من واتساب ثم اضغط «فتح معلم» وارجع هنا'))); }
                    },
                  ),
                  const SizedBox(height: 8),
                ],
                if (_waiting) ...[
                  const Center(child: SizedBox(width: 44, height: 44, child: CircularProgressIndicator(strokeWidth: 4))),
                  const SizedBox(height: 14),
                  const Text('جارٍ الدخول بحسابك…', textAlign: TextAlign.center, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 18),
                  FilledButton(key: const Key('login_done'), onPressed: _resume, child: const Text('تحقّق من الدخول')),
                  const SizedBox(height: 8),
                  TextButton(key: const Key('login_cancel'), onPressed: () => setState(() { _cancel = true; _waiting = false; }), child: const Text('إلغاء')),
                ] else ...[
                  if (_showProv('apple'))
                    FilledButton.icon(
                      onPressed: () => _social('apple'),
                      icon: const Icon(Icons.apple),
                      label: const Text('المتابعة بحساب Apple'),
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: Colors.black, foregroundColor: Colors.white),
                    ),
                  if (_showProv('google')) ...[
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: () => _social('google'),
                      icon: const GoogleLogo(),
                      label: const Text('المتابعة بحساب Google'),
                      style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
                    ),
                  ],
                ],
                const SizedBox(height: 12),
                Wrap(alignment: WrapAlignment.center, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  const Text('بالمتابعة توافق على ', style: TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                  GestureDetector(key: const Key('login_terms'), onTap: () => launchUrl(Uri.parse('${Api.base}/terms'), mode: LaunchMode.externalApplication), child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text('شروط الاستخدام', style: TextStyle(fontSize: 13, color: cs.primary, decoration: TextDecoration.underline)))),
                  const Text(' و', style: TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                  GestureDetector(key: const Key('login_privacy'), onTap: () => launchUrl(Uri.parse('${Api.base}/privacy'), mode: LaunchMode.externalApplication), child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text('سياسة الخصوصية', style: TextStyle(fontSize: 13, color: cs.primary, decoration: TextDecoration.underline)))),
                ]),
                if (_providers.isEmpty && !_devMode) Padding(padding: const EdgeInsets.only(top: 12), child: Text('جارٍ تجهيز تسجيل الدخول…', textAlign: TextAlign.center, style: TextStyle(color: cs.onSurfaceVariant))),
                if (_err != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_err!, style: TextStyle(color: cs.error))),
                if (_devMode && (!_review || _showReview)) ...[
                const SizedBox(height: 18),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'customer', label: Text('أنا عميل'), icon: Icon(Icons.home_outlined)),
                    ButtonSegment(value: 'worker', label: Text('أنا فني'), icon: Icon(Icons.build_outlined)),
                  ],
                  selected: {_role},
                  onSelectionChanged: (s) => setState(() => _role = s.first),
                ),
                const SizedBox(height: 12),
                Text(_review ? 'دخول الحساب التجريبي (للمراجعة)' : 'دخول التجربة (للمطوّر)', style: TextStyle(color: Color(0xFF454E66), fontSize: 13)),
                TextField(
                  controller: _phone,
                  enabled: !_sent,
                  keyboardType: TextInputType.phone,
                  textDirection: TextDirection.ltr,
                  decoration: InputDecoration(labelText: tr('رقم الجوال'), hintText: '05xxxxxxxx', border: OutlineInputBorder(borderRadius: BorderRadius.circular(14))),
                ),
                if (_sent) ...[
                  const SizedBox(height: 12),
                  TextField(
                    controller: _code,
                    keyboardType: TextInputType.number,
                    textDirection: TextDirection.ltr,
                    decoration: InputDecoration(labelText: tr('رمز التحقق'), border: OutlineInputBorder(borderRadius: BorderRadius.circular(14))),
                  ),
                  if (_devCode != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text('وضع التجربة: رمزك $_devCode', style: TextStyle(color: cs.primary, fontWeight: FontWeight.w700)),
                    ),
                ],
                                const SizedBox(height: 18),
                FilledButton(
                  onPressed: _busy ? null : (_sent ? _verify : _otp),
                  child: _busy ? const SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : Text(_sent ? 'دخول' : 'أرسل الرمز'),
                ),
                if (_sent) TextButton(onPressed: () => setState(() { _sent = false; _code.clear(); }), child: const Text('تغيير الرقم')),
                ],
              ]),
            ),
          ),
        ),
      ),
    );
  }
}


/// تسجيل الدخول عند الحاجة فقط (الطلب أو الطلبات أو الحساب): التصفح مفتوح للزائر. يعيد true إن صار مسجّلاً.
Future<bool> needLogin(BuildContext context) async {
  if (session.loggedIn) return true;
  await Navigator.of(context).push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => const _LoginPage()));
  return session.loggedIn;
}

/// يفتح شاشة الدخول فوق ما هو معروض (للرابط الشخصي القادم من خارج التطبيق)
Future<void> pushLogin(NavigatorState nav) => nav.push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => const _LoginPage()));

class _LoginPage extends StatefulWidget {
  const _LoginPage();

  @override
  State<_LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<_LoginPage> {
  bool _binding = false;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    session.addListener(_done);
  }

  void _close() {
    _poll?.cancel();
    final r = ModalRoute.of(context);
    if (r == null || !mounted) return;
    if (r.isCurrent) { Navigator.of(context).maybePop(); } else if (r.isActive) { Navigator.of(context).removeRoute(r); }
  }

  void _done() {
    if (!session.loggedIn || !mounted) return;
    // دعوة معلّقة: نبقى على شاشة «جارٍ تفعيل دعوتك» حتى يكتمل الربط ثم تفتح شاشة إعداده فوقنا، فلا تلمع الرئيسية بينهما
    if (LinkBinder.has) {
      if (_poll != null) return;
      setState(() => _binding = true);
      var n = 0;
      _poll = Timer.periodic(const Duration(milliseconds: 250), (t) {
        if ((!LinkBinder.has && !LinkBinder.busy && LinkBinder.setup == null) || ++n > 80) { t.cancel(); _poll = null; _close(); }
      });
      return;
    }
    _close();
  }

  @override
  void dispose() {
    _poll?.cancel();
    session.removeListener(_done);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Stack(children: [
        const LoginScreen(),
        if (_binding) Positioned.fill(child: ColoredBox(color: Theme.of(context).scaffoldBackgroundColor, child: const Center(child: Column(mainAxisSize: MainAxisSize.min, children: [CircularProgressIndicator(), SizedBox(height: 16), Text('جارٍ تفعيل دعوتك…', key: Key('binding_msg'))])))),
        PositionedDirectional(top: 0, start: 4, child: SafeArea(child: IconButton(key: const Key('login_close'), tooltip: tr('إغلاق'), icon: const Icon(Icons.close), onPressed: () => Navigator.of(context).maybePop()))),
      ]);
}
