import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/shell/order_chat.dart';
import 'package:fanni/shell/order_log.dart';

void main() {
  mergeTests();
  final ev = [
    {'at': 1, 'type': 'open', 'text': 'وصل طلبك'},
    {'at': 2, 'type': 'msg', 'text': 'متى تصل؟', 'by': {'side': 'c', 'name': 'سعد', 'role': 'عميل'}},
    {'at': 3, 'type': 'msg', 'text': 'خلال ساعة', 'by': {'side': 't', 'name': 'أبو سالم', 'role': 'فني'}},
    {'at': 4, 'type': 'msg', 'text': 'تمام', 'by': {'side': 't', 'name': 'أبو سالم', 'role': 'فني'}},
    {'at': 5, 'type': 'dispute', 'text': 'اعتراض على السعر', 'by': {'side': 'c', 'name': 'سعد', 'role': 'عميل'}},
    {'at': 6, 'type': 'x', 'text': ''},
  ];

  test('تحويل الأحداث: نظام وأشخاص ومشكلة، وبداية المتحدث، وتجاهل الفارغ', () {
    final l = orderLines(ev, viewerSide: 'c');
    expect(l.length, 5);
    expect(l[0].kind, LineKind.system);
    expect(l[1].kind, LineKind.person);
    expect(l[1].me, isTrue);
    expect(l[2].groupStart, isTrue);
    expect(l[3].groupStart, isFalse);
    expect(l[4].kind, LineKind.problem);
  });

  testWidgets('المحادثة تعرض النصوص وشريط الإجراء وتفتح ملف الشخص عند لمس الاسم', (tester) async {
    OrderLine? tapped;
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: OrderChatView(
          lines: orderLines(ev, viewerSide: 'c'),
          actionBar: const Text('إجراؤك التالي'),
          onPerson: (x) => tapped = x,
        ),
      ),
    ));
    expect(find.text('وصل طلبك'), findsOneWidget);
    expect(find.text('خلال ساعة'), findsOneWidget);
    expect(find.text('إجراؤك التالي'), findsOneWidget);
    await tester.tap(find.text('أبو سالم · فني'));
    expect(tapped?.side, 't');
  });
}

void mergeTests() {
  test('دمج رسائل المحادثة الحقيقية مع الأحداث بالترتيب، وإهمال رسائل النظام المكررة', () {
    final events = [
      {'at': 1, 'type': 'open', 'text': 'وصل طلبك'},
      {'at': 5, 'type': 'assigned', 'text': 'قبل الطلب فني'},
    ];
    final chat = [
      {'from': 'system', 'text': 'قبل الطلب فني', 'at': 5},
      {'from': 'customer', 'text': 'السلام عليكم', 'at': 6},
      {'from': 'worker', 'text': 'وعليكم السلام', 'at': 7},
      {'from': 'worker', 'text': 'أنا في الطريق', 'at': 8},
      {'id': 'open', 'kind': 'open', 'from': 'customer', 'text': 'وصف الطلب', 'at': 0},
    ];
    final l = orderLines(events, viewerSide: 'c', chat: chat, workerName: 'أبو سالم');
    expect(l.map((x) => x.text).toList(), ['وصل طلبك', 'قبل الطلب فني', 'السلام عليكم', 'وعليكم السلام', 'أنا في الطريق']);
    expect(l[2].me, isTrue);
    expect(l[3].name, 'أبو سالم');
    expect(l[3].groupStart, isTrue);
    expect(l[4].groupStart, isFalse);
  });
}
