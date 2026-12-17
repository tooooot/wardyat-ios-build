import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:fanni/api.dart';
import 'package:fanni/shell/orders_tab.dart';

http.Response _j(Object o) => http.Response(jsonEncode(o), 200, headers: {'content-type': 'application/json; charset=utf-8'});

void main() {
  final req = {'id': 'r1', 'craftName': 'سباكة', 'status': 'open', 'events': [{'at': 1, 'type': 'open', 'text': 'وصل طلبك'}]};

  testWidgets('العميل: يرى طلبه النشط ويفتحه كمحادثة', (tester) async {
    final old = Api.client;
    Api.client = MockClient((r) async => r.url.path == '/api/requests/active' ? _j({'request': req}) : _j(req));
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'cust'))));
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('order_r1')), findsOneWidget);
    await tester.tap(find.byKey(const Key('order_r1')));
    await tester.pumpAndSettle(const Duration(milliseconds: 300));
    expect(find.text('وصل طلبك'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });

  testWidgets('الفني: قائمة طلباته المسندة، وفارغة تعرض رسالة', (tester) async {
    final old = Api.client;
    Api.client = MockClient((r) async => _j({'mine': <Object>[]}));
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'tech'))));
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('orders_empty')), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });

  testWidgets('دور غير منقول بعد: صفحة مؤقتة', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'shop'))));
    expect(find.byKey(const Key('orders_soon')), findsOneWidget);
  });
}
