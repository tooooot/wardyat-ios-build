import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/main.dart';
import 'package:fanni/session.dart';
import 'helpers.dart';

/// خلل الخريطة اللحظية: بعد الدخول كان refresh() يُعلن والمستخدم مسجَّل بينما workerMode/staffMode لم تُضبط،
/// فيُبنى غلاف «عميل» (بالخريطة) لحظة ثم يُستبدل بغلاف المالك/الفني. الآن: لا إعلان يحمل مستخدماً بوضع غير مضبوط.
void main() {
  Future<List<String>> loginSnaps(WidgetTester t, Map<String, dynamic> meJson, String role) async {
    await setupApp(t);
    server.json('GET', '/api/me', meJson);
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    server.json('POST', '/api/me/role', {'ok': true, 'role': 'worker'});
    final snaps = <String>[];
    void l() => snaps.add('${session.loggedIn}|staff=${session.staffMode}|worker=${session.workerMode}');
    session.addListener(l);
    await session.loginWithToken('tok', role);
    await settle(t, 6);
    session.removeListener(l);
    await closeApp(t);
    return snaps;
  }

  testWidgets('دخول المالك: لا إعلان بمستخدم مسجَّل ووضع غير مضبوط', (t) async {
    final s = await loginSnaps(t, me(role: 'customer', staff: {'role': 'owner'}), 'customer');
    expect(s, isNotEmpty);
    expect(s.where((e) => e.startsWith('true|staff=false|worker=false')), isEmpty, reason: s.join('\n'));
    expect(s.last, 'true|staff=true|worker=false');
  });

  testWidgets('دخول الفني: لا يظهر غلاف العميل قبل الفني', (t) async {
    final s = await loginSnaps(t, me(role: 'worker', worker: worker()), 'worker');
    expect(s.where((e) => e.startsWith('true|staff=false|worker=false')), isEmpty, reason: s.join('\n'));
    expect(s.last, 'true|staff=false|worker=true');
  });

  testWidgets('دخول المشرف: لا غلاف عميل قبل لوحته', (t) async {
    final s = await loginSnaps(t, me(role: 'customer', staff: {'role': 'supervisor'}), 'customer');
    expect(s.where((e) => e.startsWith('true|staff=false|worker=false')), isEmpty, reason: s.join('\n'));
    expect(s.last, 'true|staff=true|worker=false');
  });
}
