// قرار المالك 2026-12-10: «اليوم» للتنبيهات المهمة أولاً، ولا قسم أشخاص فيه (الأشخاص في الشريط السفلي)
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/main.dart' show session;
import 'package:fanni/ui/today.dart';
import 'helpers.dart';

void main() {
  testWidgets('اليوم: التنبيه المهم أول الصفحة ولا أزرار أدوار الأشخاص', (t) async {
    await setupApp(t, user: me());
    session.user!['staff'] = {'role': 'owner', 'roleName': 'المالك'};
    server.json('GET', '/api/admin/actions', {'cards': [
      {'key': 'payments', 'icon': 'payments', 'title': 'حوالات تنتظر تأكيدك', 'count': 1, 'go': 'finance', 'sev': 'critical', 'tops': ['20 ريال']},
    ], 'stats': []});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: TodayView(onGo: print))));
    await settle(t);
    for (final k in ['today_supervisors', 'today_shops', 'today_workers', 'today_ests', 'today_customers']) {
      expect(find.byKey(Key(k)), findsNothing);
    }
    expect(find.text('الأشخاص'), findsNothing);
    expect(find.byKey(const Key('my_tasks')), findsOneWidget);
    expect(t.getTopLeft(find.byKey(const Key('my_tasks'))).dy, lessThan(200));
    await closeApp(t);
  });
}
