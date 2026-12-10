// «ما جاني حقي» (2026-12-10): العميل يجيب بضغطة من شاشة طلبه
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/request_screen.dart';
import 'helpers.dart';

void main() {
  testWidgets('سؤال «هل دفعت؟» بثلاثة أزرار، و«دفعت كاش» يُرسل بضغطة', (t) async {
    await setupApp(t, user: me());
    final r = {...request(status: 'done'), 'unpaidAsk': true};
    server.json('GET', '/api/requests/q1', r);
    server.json('POST', '/api/requests/q1/unpaid', {...r, 'unpaidAsk': false});
    await t.pumpWidget(const MaterialApp(home: RequestScreen(requestId: 'q1')));
    await settle(t, 4);
    expect(find.byKey(const Key('unpaid_card')), findsOneWidget);
    expect(find.byKey(const Key('unpaid_transfer')), findsOneWidget);
    expect(find.byKey(const Key('unpaid_not')), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('unpaid_cash')));
    await t.tap(find.byKey(const Key('unpaid_cash')));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/unpaid').first.$3['answer'], 'cash');
    expect(find.byKey(const Key('unpaid_card')), findsNothing);
    await closeApp(t);
  });
}
