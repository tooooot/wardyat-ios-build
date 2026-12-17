import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:fanni/api.dart';
import 'package:fanni/shell/order_chat_screen.dart';

void main() {
  sendTests();
  testWidgets('الشاشة تجلب الطلب وتعرض أحداثه كمحادثة', (tester) async {
    final old = Api.client;
    Api.client = MockClient((req) async {
      expect(req.url.path, '/api/requests/r1');
      return http.Response(jsonEncode({
        'craftName': 'سباكة',
        'events': [
          {'at': 1, 'type': 'open', 'text': 'وصل طلبك'},
          {'at': 2, 'type': 'msg', 'text': 'أنا في الطريق', 'by': {'side': 't', 'name': 'أبو سالم', 'role': 'فني'}},
        ],
      }), 200, headers: {'content-type': 'application/json; charset=utf-8'});
    });
    await tester.pumpWidget(const MaterialApp(home: OrderChatScreen(requestId: 'r1', refresh: Duration(hours: 1))));
    await tester.pump();
    await tester.pump();
    expect(find.text('سباكة'), findsOneWidget);
    expect(find.text('أنا في الطريق'), findsOneWidget);
    expect(find.text('وصل طلبك'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });
}

void sendTests() {
  testWidgets('العميل يرى رسائل المحادثة ويرسل رسالة', (tester) async {
    final old = Api.client;
    final sent = <String>[];
    Api.client = MockClient((req) async {
      if (req.url.path == '/api/requests/r1/chat') {
        if (req.method == 'POST') { sent.add(jsonDecode(req.body)['text'] as String); return http.Response('{"ok":true}', 200, headers: {'content-type': 'application/json'}); }
        return http.Response(jsonEncode({'messages': [{'from': 'worker', 'text': 'أنا في الطريق', 'at': 5}]}), 200, headers: {'content-type': 'application/json; charset=utf-8'});
      }
      return http.Response(jsonEncode({'craftName': 'سباكة', 'events': []}), 200, headers: {'content-type': 'application/json; charset=utf-8'});
    });
    await tester.pumpWidget(const MaterialApp(home: OrderChatScreen(requestId: 'r1', chatPath: '/api/requests/r1/chat', refresh: Duration(hours: 1))));
    await tester.pump();
    await tester.pump();
    expect(find.text('أنا في الطريق'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('order_input')), 'تمام');
    await tester.tap(find.byKey(const Key('order_send')));
    await tester.pump();
    await tester.pump();
    expect(sent, ['تمام']);
    await tester.pumpWidget(const SizedBox());
    Api.client = old;
  });
}
