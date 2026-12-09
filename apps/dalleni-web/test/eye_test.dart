import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/eye.dart';
import 'package:fanni/ui/net/eye_timeline.dart';
import 'helpers.dart';

void main() {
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
