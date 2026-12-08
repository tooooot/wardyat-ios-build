import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/main.dart' show session;
import 'package:fanni/ui/today.dart';
import 'helpers.dart';

void main() {
  testWidgets('قرار المالك: الأشخاص من «اليوم»، وبطاقتهم فيها التحكم بلا انتقال', (t) async {
    todayPeople.value = null;
    await setupApp(t, user: me());
    session.user!['staff'] = {'role': 'owner', 'roleName': 'المالك'};
    server.json('GET', '/api/admin/actions', {'cards': [], 'stats': []});
    server.json('GET', '/api/admin/people/shop', {'items': [{'id': 'p1', 'name': 'محل البرد', 'state': 'linked', 'stage': 5}]});
    server.json('GET', '/api/admin/control/shop/p1', {'status': 'active', 'holds': [], 'actions': ['suspend', 'delete'], 'canDelete': true, 'history': []});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: TodayView(onGo: print))));
    await settle(t);
    await t.tap(find.byKey(const Key('today_shops')));
    await settle(t);
    await t.ensureVisible(find.byKey(const Key('control_p1')));
    await t.tap(find.byKey(const Key('control_p1')));
    await settle(t);
    expect(find.byKey(const Key('ctl_delete')), findsOneWidget);
    expect(find.byType(AppBar), findsNothing);
    todayPeople.value = null;
    await closeApp(t);
  });
}
