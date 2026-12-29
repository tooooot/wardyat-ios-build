import 'ui/chase_screen.dart' show ChaseWatcher;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api.dart';
import 'screen_log.dart';
import 'realtime.dart';
import 'native.dart';

class Session extends ChangeNotifier {
  Map<String, dynamic>? user;
  Map<String, dynamic>? worker;
  bool loading = true;
  bool workerMode = false;
  bool staffMode = false;
  bool get isStaff => user?['staff'] != null;
  /// المدير يبدأ بلوحته ولو كان له ملف فني
  bool get isOwner => user?['staff']?['role'] == 'owner';
  /// دوري في الشبكة: محل و/أو مؤسسة و/أو مشرف
  Map<String, dynamic>? net;
  bool preferCustomer = false;
  /// صاحب محل (ولو كان مشرفاً) أو مؤسسة يفتح على صفحته، والمدير يبقى على لوحة الإدارة
  /// ربط للتوّ بدعوة محل: يفتح على صفحة محله ولو كان حسابه حساب المدير (يعود للوحة من القائمة)
  bool shopFirst = false;
  bool get _tryOk => tryLabel == null || tryLabel == 'محل' || viewOnly;
  bool get partnerShop => _tryOk && !preferCustomer && net?['shop'] != null && (net?['owner'] != true || shopFirst);
  bool get partnerEst => _tryOk && !preferCustomer && net?['est'] != null && net?['shop'] == null && net?['owner'] != true && !isStaff;

  bool _moneyWatch = false;
  /// حوالة أُكِّدت أو حصة صُرفت: تتحدّث أرقام صاحبها (دخل المشرف، مستحق الفني) بلا خروج من الشاشة
  void _watchMoney() {
    if (_moneyWatch) return;
    _moneyWatch = true;
    Realtime.events.listen((e) async {
      if (e.type != 'money' || user == null) return;
      await loadNet();
      notifyListeners();
    });
  }

  Future<void> loadNet() async {
    try {
      final j = await Api.get('/api/me/network');
      net = j.containsKey('shop') ? j : null;
    } catch (_) {
      net = null;
    }
  }

  void openWorker() {
    staffMode = false;
    workerMode = true;
    preferCustomer = true;
    notifyListeners();
  }

  void openStaff() {
    shopFirst = false;
    preferCustomer = true;
    setStaff();
  }

  /// بعد ربط دعوة: يفتح فوراً على دوره الجديد دون إغلاق التطبيق
  void openPartner({bool shop = false}) {
    preferCustomer = false;
    shopFirst = shop;
    staffMode = isStaff;
    workerMode = !isStaff && user?['role'] == 'worker' && worker != null;
    notifyListeners();
  }
  /// بيئة التجربة: اسم الدور الذي يجرّبه المالك الآن (null = حسابه الحقيقي)، وجلسته الأصلية محفوظة للعودة
  String? tryLabel;
  /// معاينة حساب حقيقي بصلاحية قراءة فقط (الخادم يمنع أي تعديل)
  bool get viewOnly => tryLabel != null && tryLabel!.startsWith('معاينة');
  String? _ownerToken;

  bool get loggedIn => user != null;
  /// الجلسة محفوظة لكن الخادم لا يردّ (شبكة ضعيفة): تُعرض شاشة إعادة المحاولة لا الدخول
  bool offline = false;
  static Duration retryDelay = const Duration(seconds: 2);

  Future<void> retry() async {
    offline = false;
    loading = true;
    notifyListeners();
    await boot();
  }

  Future<void> boot() async {
    await Api.loadToken();
    try {
      final p = await SharedPreferences.getInstance();
      _ownerToken = p.getString('owner_token');
      tryLabel = _ownerToken == null ? null : p.getString('try_label');
    } catch (_) {}
    if (Api.token != null) {
      for (var i = 0; i < 3 && !loggedIn && !offline; i++) {
        try {
          await refresh();
          workerMode = Uri.base.queryParameters['role'] == 'worker' || (!isOwner && user?['role'] == 'worker' && worker != null && Uri.base.queryParameters['role'] != 'customer');
          if (isStaff && !workerMode) staffMode = true;              // الموظف يفتح لوحته مباشرة لا شاشة العميل
          if (tryLabel != null) { staffMode = isStaff; workerMode = !isStaff && user?['role'] == 'worker' && worker != null; }
        } on ApiError catch (e) {
          if (e.status == 401 && _ownerToken != null) { await backToMe(); break; }   // انتهت مدة المعاينة: يعود المالك لحسابه
          if (e.status == 401) { await Api.saveToken(null); break; }
          if (e.status == 0) {                               // انقطاع/بطء شبكة: لا نرمي المستخدم لشاشة الدخول
            if (i == 2) offline = true; else await Future.delayed(retryDelay);
          } else {
            break;
          }
        }
      }
    }
    loading = false;
    notifyListeners();
  }

  /// quiet: لا إعلان للواجهة؛ المُستدعي يضبط workerMode/staffMode ثم يُعلن مرة واحدة (وإلا ظهر غلاف العميل بالخريطة لحظة ثم استُبدل)
  Future<void> refresh({bool quiet = false}) async {
    final j = await Api.get('/api/me');
    user = Map<String, dynamic>.from(j['user']);
      ScreenLog.team(user?['record'] == true);
    final srvLang = user?['lang'];
    if (srvLang is String) I18n.applyServer(srvLang);   // لغته المحفوظة في حسابه تُطبَّق على جهاز جديد
    worker = j['worker'] == null ? null : Map<String, dynamic>.from(j['worker']);
    await loadNet();
    Realtime.start();
    _watchMoney();
    ChaseWatcher.start();
    Native.initPush();
    if (!quiet) notifyListeners();
  }

  Future<void> loginWithToken(String token, String role) async {
    await Api.saveToken(token);
    if (role == 'worker') await Api.post('/api/me/role', {'role': 'worker'});
    await refresh(quiet: true);
    workerMode = role == 'worker' || (!isOwner && user?['role'] == 'worker' && worker != null);   // فني عاد للدخول بلا اختيار دور: يُفتح كفني
    staffMode = isStaff && !workerMode;
    notifyListeners();
  }

  Future<void> login(String phone, String code, String role) async {
    final j = await Api.post('/api/auth/verify', {'phone': phone, 'code': code, 'role': role});
    await Api.saveToken(j['token']);
    await refresh(quiet: true);
    workerMode = role == 'worker';
    staffMode = isStaff && !workerMode;
    notifyListeners();
  }

  void setStaff() {
    if (!isStaff) return;
    staffMode = true;
    workerMode = false;
    notifyListeners();
  }

  void setMode(bool w) {
    shopFirst = false;
    preferCustomer = true;
    staffMode = false;
    workerMode = w;
    notifyListeners();
  }

  /// يبدّل المالك لحساب تجريبي معزول بضغطة؛ يرجع نص الدور، أو رابط لوحة المشرف (تُفتح في المتصفح بلا تبديل)
  Future<Map<String, dynamic>> tryAs(String as) async {
    final j = await Api.post('/api/admin/try', {'as': as});
    if (j['token'] == null) return j;
    final p = await SharedPreferences.getInstance();
    if (_ownerToken == null) { _ownerToken = Api.token; await p.setString('owner_token', _ownerToken!); }
    tryLabel = j['label'].toString();
    await p.setString('try_label', tryLabel!);
    await Api.saveToken(j['token'].toString());
    await refresh(quiet: true);
    preferCustomer = as != 'shop';
    staffMode = isStaff;
    workerMode = !isStaff && as == 'worker';
    notifyListeners();
    return j;
  }

  /// معاينة شخص حقيقي بصلاحية قراءة فقط لمدة 30 دقيقة (تُسجَّل في التدقيق)
  Future<void> viewAs(String userId) async {
    final j = await Api.post('/api/admin/viewas', {'userId': userId});
    final p = await SharedPreferences.getInstance();
    if (_ownerToken == null) { _ownerToken = Api.token; await p.setString('owner_token', _ownerToken!); }
    tryLabel = 'معاينة: ${j['label']} · قراءة فقط';
    await p.setString('try_label', tryLabel!);
    await Api.saveToken(j['token'].toString());
    await refresh(quiet: true);
    preferCustomer = false;
    staffMode = isStaff;
    workerMode = !isStaff && user?['role'] == 'worker' && worker != null;
    notifyListeners();
  }

  /// عودة المالك لحسابه الحقيقي
  Future<void> backToMe() async {
    final t = _ownerToken;
    _ownerToken = null; tryLabel = null;
    try { final p = await SharedPreferences.getInstance(); await p.remove('owner_token'); await p.remove('try_label'); } catch (_) {}
    await Api.saveToken(t);
    if (t == null) { ScreenLog.team(false); user = null; worker = null; notifyListeners(); return; }
    await refresh(quiet: true);
    staffMode = isStaff; workerMode = false;
    notifyListeners();
  }

  Future<void> logout() async {
    if (tryLabel != null) return backToMe();
    // الخروج لا ينتظر الشبكة ولا الإضافات الأصلية: نمسح الجلسة فوراً ونُنظّف الجهاز في الخلفية
    final cleanup = Native.forget().timeout(const Duration(seconds: 4), onTimeout: () {}).catchError((_) {});
    Realtime.stop();
    ChaseWatcher.stop();
    await Api.saveToken(null);
    ScreenLog.team(false);
    user = null;
    worker = null;
    net = null;
    preferCustomer = false;
    workerMode = false;
    staffMode = false;
    notifyListeners();
    await cleanup;
  }
}
