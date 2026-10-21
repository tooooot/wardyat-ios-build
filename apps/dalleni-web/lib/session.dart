import 'package:flutter/foundation.dart';
import 'api.dart';
import 'realtime.dart';
import 'native.dart';

class Session extends ChangeNotifier {
  Map<String, dynamic>? user;
  Map<String, dynamic>? worker;
  bool loading = true;
  bool workerMode = false;
  bool staffMode = false;
  bool get isStaff => user?['staff'] != null;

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
    if (Api.token != null) {
      for (var i = 0; i < 3 && !loggedIn && !offline; i++) {
        try {
          await refresh();
          workerMode = Uri.base.queryParameters['role'] == 'worker' || (user?['role'] == 'worker' && worker != null && Uri.base.queryParameters['role'] != 'customer');
        } on ApiError catch (e) {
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

  Future<void> refresh() async {
    final j = await Api.get('/api/me');
    user = Map<String, dynamic>.from(j['user']);
    worker = j['worker'] == null ? null : Map<String, dynamic>.from(j['worker']);
    Realtime.start();
    Native.initPush();
    notifyListeners();
  }

  Future<void> loginWithToken(String token, String role) async {
    await Api.saveToken(token);
    if (role == 'worker') await Api.post('/api/me/role', {'role': 'worker'});
    await refresh();
    workerMode = role == 'worker';
    notifyListeners();
  }

  Future<void> login(String phone, String code, String role) async {
    final j = await Api.post('/api/auth/verify', {'phone': phone, 'code': code, 'role': role});
    await Api.saveToken(j['token']);
    await refresh();
    workerMode = role == 'worker';
    notifyListeners();
  }

  void setStaff() {
    if (!isStaff) return;
    staffMode = true;
    workerMode = false;
    notifyListeners();
  }

  void setMode(bool w) {
    staffMode = false;
    workerMode = w;
    notifyListeners();
  }

  Future<void> logout() async {
    // الخروج لا ينتظر الشبكة ولا الإضافات الأصلية: نمسح الجلسة فوراً ونُنظّف الجهاز في الخلفية
    final cleanup = Native.forget().timeout(const Duration(seconds: 4), onTimeout: () {}).catchError((_) {});
    Realtime.stop();
    await Api.saveToken(null);
    user = null;
    worker = null;
    workerMode = false;
    staffMode = false;
    notifyListeners();
    await cleanup;
  }
}
