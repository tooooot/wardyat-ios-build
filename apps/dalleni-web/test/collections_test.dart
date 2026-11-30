// صفحة التحصيل: ما تنتظر متابعته، ورفع الإيصال عن الفني
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/collections.dart';
import 'package:fanni/ui/worker_home.dart' show pickReceipt;
import 'helpers.dart';

void main() {
  testWidgets('المحل يرى فنيه المتأخر ويرفع إيصاله للإدارة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/collections', {'items': [{'workerId': 'w1', 'name': 'سعيد', 'amount': 60, 'orders': 6, 'days': 4, 'daysLeft': 2, 'stage': 'shop', 'yours': true, 'as': 'shop', 'lang': 'ur', 'covered': false, 'phone': '966500000001', 'wa': 'https://wa.me/966500000001?text=x'}], 'langs': {'ar': 'العربية', 'ur': 'اردو'}, 'enforce': false, 'canToggle': false});
    server.json('POST', '/api/me/collections/w1/receipt', {'ok': true});
    pickReceipt = () async => 'data:image/jpeg;base64,eA==';
    await t.pumpWidget(const MaterialApp(home: CollectionsScreen()));
    await t.pumpAndSettle();
    expect(find.text('سعيد · 60 ريال'), findsOneWidget);
    expect(find.byKey(const Key('col_enforce')), findsNothing);
    await t.tap(find.byKey(const Key('col_up_w1')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('col_send')));
    await t.pumpAndSettle();
    final sent = server.where('POST', '/api/me/collections/w1/receipt').single.$3;
    expect(sent['amount'], 60);
    expect(sent['image'], startsWith('data:image/'));
  });
}
