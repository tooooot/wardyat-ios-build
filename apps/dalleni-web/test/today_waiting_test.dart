// «اليوم»: العميل المنتظر بلا فني أول بطاقة، بزرّ «دلّني على الحل» وزرّ الاتصال وفتح الطلب
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/today.dart';
import 'helpers.dart';

void main() {
  testWidgets('بطاقة العميل المنتظر: اسمه وحيّه ودقائقه، والأزرار الثلاثة تعمل', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/actions', {'cards': [
      {'key': 'waiting', 'icon': 'assignment_late', 'title': 'أم سارة ينتظر سباكة', 'count': 2, 'go': 'expansion', 'sev': 'critical', 'tops': ['حي النزهة', 'منذ 44 د'], 'req': {'id': 'q1', 'phone': '966555000001', 'minutes': 44}},
      {'key': 'payments', 'icon': 'payments', 'title': 'حوالات تنتظر تأكيدك', 'count': 1, 'go': 'finance', 'sev': 'critical', 'tops': ['20 ريال']},
    ]});
    final went = <String>[];
    await t.pumpWidget(MaterialApp(home: Scaffold(body: TodayView(onGo: went.add))));
    await settle(t, 4);
    expect(find.byKey(const Key('waiting_title')), findsOneWidget);
    expect(find.textContaining('أم سارة'), findsOneWidget);
    expect(find.textContaining('حي النزهة · منذ 44 د'), findsOneWidget);
    expect(find.byKey(const Key('act_n_waiting')), findsOneWidget);
    // البطاقة فوق الحوالات
    expect(t.getTopLeft(find.byKey(const Key('act_waiting'))).dy, lessThan(t.getTopLeft(find.byKey(const Key('act_payments'))).dy));
    await t.tap(find.byKey(const Key('waiting_solve')));
    await t.tap(find.byKey(const Key('waiting_open')));
    expect(went, ['expansion', 'request:q1']);
    await t.tap(find.byKey(const Key('waiting_call')));
    await settle(t, 2);
    expect(launched.single, startsWith('https://wa.me/966555000001'));
    await closeApp(t);
  });
}
