import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:fanni/api.dart';
import 'package:fanni/shell/orders_tab.dart';

http.Response _j(Object o) => http.Response(jsonEncode(o), 200, headers: {'content-type': 'application/json; charset=utf-8'});

void main() {
  shopOrders();
  final req = {'id': 'r1', 'craftName': 'سباكة', 'status': 'open', 'events': [{'at': 1, 'type': 'open', 'text': 'وصل طلبك'}]};

  testWidgets('العميل: يرى طلبه النشط ويفتحه كمحادثة', (tester) async {
    final old = Api.client;
    Map<String, dynamic> caseJ(String id) => {'id': id, 'role': 'c', 'title': 'ملف #$id', 'header': {'visits': 1, 'techs': 1, 'days': 1, 'complaint': null, 'with': null}, 'items': [{'id': 'x1', 'type': 'sys', 'text': 'TXT', 'at': 1}], 'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'acts': [], 'turn': null};
    Api.client = MockClient((r) async => r.url.path == '/api/requests/active' ? _j({'request': req}) : r.url.path.startsWith('/api/me/case/') ? _j(caseJ('r1')) : _j(req));
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'cust'))));
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('order_r1')), findsOneWidget);
    await tester.tap(find.byKey(const Key('order_r1')));
    await tester.pumpAndSettle(const Duration(milliseconds: 300));
    expect(find.text('ملف #r1'), findsOneWidget);   // صفحة الطلب الكاملة
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });

  testWidgets('الفني: قائمة طلباته المسندة، وفارغة تعرض رسالة', (tester) async {
    final old = Api.client;
    Api.client = MockClient((r) async => _j({'assigned': <Object>[]}));
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'tech'))));
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('orders_empty')), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });

  testWidgets('دور غير منقول بعد: صفحة مؤقتة', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'est'))));
    expect(find.byKey(const Key('orders_soon')), findsOneWidget);
  });
}

void shopOrders() {
  testWidgets('المحل: طلباته من نقطة المحل ويفتحها كمحادثة', (tester) async {
    final old = Api.client;
    final req = {'id': 'r9', 'craftName': 'سباكة', 'status': 'open', 'events': [{'at': 1, 'type': 'open', 'text': 'وصل إليكم الطلب'}]};
    Api.client = MockClient((r) async {
      if (r.url.path == '/api/partner/tk/orders') return _j({'items': [req]});
      if (r.url.path.startsWith('/api/me/case/')) return _j({'id': 'r9', 'role': 's', 'title': 'ملف #r9', 'header': {'visits': 1, 'techs': 1, 'days': 1, 'complaint': null, 'with': null}, 'items': [{'id': 'x1', 'type': 'sys', 'text': 'وصل إليكم الطلب', 'at': 1}], 'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'acts': [], 'turn': null});
      return _j({});
    });
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'shop', shopToken: 'tk'))));
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('order_r9')), findsOneWidget);
    await tester.tap(find.byKey(const Key('order_r9')));
    await tester.pumpAndSettle(const Duration(milliseconds: 300));
    expect(find.text('وصل إليكم الطلب'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });

  testWidgets('المشرف والمالك: من نقطة الإدارة', (tester) async {
    final old = Api.client;
    Api.client = MockClient((r) async => r.url.path == '/api/admin/requests' ? _j({'items': [{'id': 'r5', 'craftName': 'كهرباء', 'status': 'working', 'events': []}]}) : _j({}));
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: ShellOrdersTab(role: 'own'))));
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('order_r5')), findsOneWidget);
    expect(find.text('قيد العمل'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });
}
