// تبويب «المالية» للفني داخل الغلاف الجديد: يُرسم بلا خطأ بحساب فني فيه تقييم وعمولة مستحقة
import 'package:fanni/ui/worker_home.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers.dart';

void main() {
  testWidgets('المالية للفني: بلا استثناء ومع كشف حساب وفاتورة', (t) async {
    final w = worker(verified: true, jobs: 3)..addAll({'rating': 4.7, 'ratingCount': 3, 'commissionDue': 5});
    await setupApp(t, user: me(role: 'worker', worker: w), workerMode: true);
    server.json('GET', '/api/worker/requests', {'assigned': [], 'open': [], 'today': {'jobs': 1, 'earned': 40}, 'hot': []});
    server.json('GET', '/api/worker/statement', {
      'totals': {'earned': 30, 'pending': 0},
      'items': [{'requestId': 'r1', 'craft': null, 'collected': 40, 'due': 5, 'platform': 3, 'sponsor': 2, 'at': 1790000000000, 'status': 'due'}],
      'invoices': [{'period': '2026-12', 'label': 'ديسمبر', 'no': 'A1', 'orders': 1, 'total': 5, 'paid': 0, 'status': 'due', 'due': 5}],
      'payments': [],
    });
    await t.pumpWidget(const MaterialApp(home: Directionality(textDirection: TextDirection.rtl, child: WorkerEarningsView())));
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull);
    expect(find.text('الأرباح'), findsOneWidget);
  });
}
