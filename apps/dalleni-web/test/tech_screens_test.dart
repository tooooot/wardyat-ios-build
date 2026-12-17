// «ملفي» و«المالية» للفني بشكل البروتوتايب
import 'package:fanni/shell/tech_finance.dart';
import 'package:fanni/shell/tech_profile.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers.dart';

void main() {
  testWidgets('ملفي للفني: دليل بخطوات حقيقية وملخص وصفوف', (t) async {
    final w = worker(verified: true, jobs: 3)..addAll({'rating': 4.7, 'ratingCount': 3, 'idStatus': 'approved', 'prices': {'ac': 50}, 'sponsorName': 'محل البرد'});
    await setupApp(t, user: me(role: 'worker', worker: w), workerMode: true);
    server.json('GET', '/api/worker/team/invites', {'items': [{'status': 'msg', 'stg': {'n': 3}}]});
    server.json('GET', '/api/worker/requests', {'assigned': [], 'today': {'jobs': 2, 'earned': 260}});
    await t.pumpWidget(const MaterialApp(home: Directionality(textDirection: TextDirection.rtl, child: Scaffold(body: ShellTechProfile()))));
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull);
    expect(find.textContaining('دليلك'), findsOneWidget);
    expect(find.textContaining('4 من 5'), findsOneWidget, reason: 'هوية وأسعار ودعوة وفيديو');
  });

  testWidgets('المالية للفني: فاتورة وكشف وتوزيع من كشف الخادم', (t) async {
    await setupApp(t, user: me(role: 'worker', worker: worker(verified: true)), workerMode: true);
    server.json('GET', '/api/worker/statement', {
      'totals': {'earned': 30, 'due': 5},
      'items': [{'requestId': 'r1', 'craft': null, 'collected': 40, 'due': 5, 'platform': 3, 'sponsor': 2, 'at': 1790000000000}],
      'invoices': [{'period': '2026-12', 'label': 'ديسمبر 2026', 'orders': 1, 'total': 5, 'status': 'open_month'}],
      'dueDay': 5,
    });
    await t.pumpWidget(const MaterialApp(home: Directionality(textDirection: TextDirection.rtl, child: Scaffold(body: ShellTechFinance()))));
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull);
    expect(find.byKey(const Key('fin_invoice')), findsOneWidget);
    expect(find.text('5 ريال'), findsOneWidget);
    expect(find.byKey(const Key('fin_pay')), findsOneWidget);
    expect(find.byKey(const Key('fin_split')), findsOneWidget);
  });
}
