// كل سطر في الجرس يفتح موضع تنفيذه
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/notices.dart';
import 'package:fanni/ui/open_notice.dart';
import 'helpers.dart';

void main() {
  testWidgets('«بلاغ على عملك» يفتح تفاصيله بزر الاتصال لا طريقاً مسدوداً', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/notices', {'items': [{'kind': 'work_ticket', 'title': 'بلاغ على عملك', 'sub': 'اتصل', 'requestId': 'r1', 'text': 'لا يبرد', 'customerName': 'نورة', 'customerPhone': '966500000009', 'urgent': true}]});
    await t.pumpWidget(const MaterialApp(home: NoticesScreen()));
    await t.pumpAndSettle();
    await t.tap(find.text('بلاغ على عملك'));
    await t.pumpAndSettle();
    expect(find.byType(WorkerTicketScreen), findsOneWidget);
    expect(find.text('لا يبرد'), findsOneWidget);
    expect(find.byKey(const Key('wt_call')), findsOneWidget);
  });

  test('بيانات إشعار الجوال تُترجم إلى موضعها', () {
    expect(noticeFromPush({'type': 'shop', 'kind': 'due', 'id': 't1'}), {'kind': 'shop_ticket', 'ticketId': 't1'});
    expect(noticeFromPush({'type': 'area', 'kind': 'ticket'})?['kind'], 'area_ticket');
    expect(noticeFromPush({'type': 'payment'})?['kind'], 'dues');
    expect(noticeFromPush({'type': 'newRequest'}), null);
  });
}
