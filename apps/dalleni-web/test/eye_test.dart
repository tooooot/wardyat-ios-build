import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/eye.dart';
import 'package:fanni/ui/net/eye_timeline.dart';
import 'helpers.dart';

void main() {
  testWidgets('العين تلتقط ضغطة زر داخل قائمة (مفتاحه بلا معرّفات)', (t) async {
    Eye.I.start();
    await t.pumpWidget(MaterialApp(home: Scaffold(body: ListView(children: [
      for (var i = 0; i < 3; i++) Card(child: OutlinedButton(key: Key('sup_delete'), onPressed: () {}, child: Text('احذف $i'))),
    ]))));
    await t.tap(find.text('احذف 1'));
    await t.pump();
    final taps = Eye.I.pending.where((e) => e['k'] == 'tap').map((e) => e['n']).toList();
    Eye.I.stop();
    await t.pumpWidget(const SizedBox());
    expect(taps, ['sup_delete']);
  });

  test('العين: مفتاح الزر يُنظَّف من المعرّفات، واسم الشاشة أول كلمة من عنوانها', () {
    expect(Eye.normKey('tp_shop:p1abc23'), 'tp_shop');
    expect(Eye.normKey('open_account'), 'open_account');
    expect(Eye.normKey('ta_supervisor:e9121d433f'), 'ta_supervisor');
    expect(Eye.screenOf('شجرة سعد الحمدي'), 'شجرة');
    expect(Eye.screenOf(null), '');
    expect(friendly('tab_requests'), 'تبويب الطلبات');
    expect(friendly('accept'), 'قبول');
    final m = mergeRuns([{'k': 'tap', 'n': 'a'}, {'k': 'tap', 'n': 'a'}, {'k': 'tap', 'n': 'a'}, {'k': 'screen', 'n': 'x'}]);
    expect(m.length, 2); expect(m.first['count'], 3);
  });

  testWidgets('الخط الزمني: ملخص وأحداث بألوانها وضغطة ميتة', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    final now = DateTime.now().millisecondsSinceEpoch;
    server.json('GET', '/api/admin/eye/u1', {
      'user': {'id': 'u1', 'name': 'ريم', 'role': 'customer'},
      'summary': {'screens': 2, 'taps': 5, 'rage': 1, 'idle': 1, 'devices': 1, 'lastScreen': 'حسابي'},
      'events': [
        {'t': now - 5000, 'k': 'screen', 'n': 'حسابي'}, {'t': now - 3000, 'k': 'tap', 'n': 'save'},
        {'t': now - 2000, 'k': 'rage', 'n': 'save'}, {'t': now - 1000, 'k': 'api_fail', 'n': 'POST /x 500'},
      ],
    });
    await t.pumpWidget(const MaterialApp(home: EyeTimelineScreen(userId: 'u1', name: 'ريم')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('eye_summary')), findsOneWidget);
    expect(find.textContaining('1 ضغطة ميتة'), findsOneWidget);
    expect(find.textContaining('ضغطات متكررة بلا استجابة'), findsOneWidget);
    expect(find.textContaining('فتح شاشة · حسابي'), findsOneWidget);
    expect(find.textContaining('عطل · POST /x 500'), findsOneWidget);
  });
}
