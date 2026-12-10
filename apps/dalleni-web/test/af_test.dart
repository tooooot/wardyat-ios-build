// «ملف الإجراء»: القائمة والملف وبطاقة «المطلوب الآن»
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/af_screen.dart';
import 'package:fanni/ui/case_screen.dart';
import 'helpers.dart';

void main() {
  testWidgets('القائمة: عليّ الدور أولاً، والملف يعرض الخطوة والخيار الأفضل وينفّذ', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/af', {
      'mine': [{'requestId': 'r1', 'title': 'العمل غير مكتمل', 'sub': 'نورة · الفني سعيد', 'craft': 'مكيفات', 'turn': 'المحل', 'mine': true, 'mins': 3, 'pct': 20, 'late': false, 'left': 'باقي 3 د'}],
      'others': [{'requestId': 'r2', 'title': 'سلوك', 'sub': '', 'craft': 'سباكة', 'turn': 'المالك', 'mine': false, 'mins': 100, 'pct': 80, 'late': false, 'left': 'باقي 100 د'}],
      'closed': [], 'counts': {'mine': 1, 'others': 1},
    });
    server.json('GET', '/api/me/af/r1', {
      'id': 'r1', 'role': 's', 'ticketId': 't1', 'title': 'العمل غير مكتمل · مكيفات', 'craft': 'مكيفات', 'status': 'open', 'step': 1, 'steps': ['فتح', 'المحل', 'المشرف', 'المالك', 'إغلاق'],
      'complaint': {'text': 'ما برد', 'customer': 'نورة'}, 'turn': {'who': 'المحل', 'mine': true, 'left': 'باقي 3 د', 'pct': 20, 'late': false, 'text': 'عليك الدور الآن'},
      'evidence': {'before': null, 'after': null, 'photos': 0},
      'now': {'who': 'المطلوب منك الآن', 'title': 'اختر حلاً', 'options': [
        {'key': 'redo_same', 'label': 'إصلاح مجاني من الفني نفسه', 'sub': 'بلا كلفة', 'disabled': false, 'star': false, 'endpoint': '/api/partner/x/tickets/t1/resolve', 'body': {'action': 'redo_same'}},
        {'key': 'compensate', 'label': 'تعويض العميل من حصتك', 'sub': 'حتى 150 ريال', 'effect': 'يُخصم من حصتك', 'suggestAmount': 45, 'disabled': false, 'star': true, 'starWhy': 'تقييم منخفض', 'endpoint': '/api/partner/x/tickets/t1/resolve', 'body': {'action': 'compensate'}, 'needs': 'amount', 'max': 150},
      ]},
      'timeline': [{'at': 1, 'text': 'فُتحت الشكوى', 'who': 'نورة', 'kind': 'bad'}], 'calls': [],
    });
    server.json('POST', '/api/partner/x/tickets/t1/resolve', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: AfInboxScreen()));
    await settle(t, 4);
    expect(find.text('عليّ الدور الآن (1)'), findsOneWidget); expect(find.text('بانتظار غيري (1)'), findsOneWidget);
    await t.tap(find.byKey(const Key('af_r1'))); await settle(t, 4);
    expect(find.byKey(const Key('af_now')), findsOneWidget); expect(find.text('عليك الدور الآن'), findsOneWidget);
    expect(find.byKey(const Key('af_step_1')), findsOneWidget); expect(find.text('الأفضل'), findsOneWidget);
    expect(find.byType(TextField), findsNothing, reason: 'لا خانة كتابة قبل اختيار إجراء');
    await t.tap(find.byKey(const Key('af_opt_compensate'))); await t.pump();
    expect(find.byKey(const Key('af_amount')), findsOneWidget);
    expect(find.byKey(const Key('af_effect_compensate')), findsOneWidget);
    expect(find.widgetWithText(TextField, '45'), findsOneWidget, reason: 'المبلغ المقترح معبّأ مسبقاً');
    await t.enterText(find.byKey(const Key('af_amount')), '40');
    await t.ensureVisible(find.byKey(const Key('af_go'))); await t.tap(find.byKey(const Key('af_go'))); await settle(t, 4);
    final c = server.where('POST', '/api/partner/x/tickets/t1/resolve').toList(); expect(c.length, 1); expect(c.first.$3['amount'], 40); expect(c.first.$3['action'], 'compensate');
    await closeApp(t);
  });

  testWidgets('الطلب: زر «تحويل لشكوى» للعميل يفتح الشكوى بسببها ثم ملف الإجراء', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1', {'id': 'r1', 'role': 'c', 'title': 'ملف #r1', 'header': {'visits': 1, 'techs': 1, 'days': 1, 'complaint': null, 'with': null}, 'items': [], 'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'canSend': true, 'canNote': false, 'canComplain': true, 'complainId': 'r1', 'hasFile': false, 'calls': []});
    server.json('POST', '/api/requests/r1/complain', {'ok': true});
    server.json('GET', '/api/me/af/r1', {'id': 'r1', 'role': 'c', 'title': 'شكوى', 'status': 'open', 'step': 1, 'steps': ['فتح', 'المحل', 'المشرف', 'المالك', 'إغلاق'], 'complaint': null, 'turn': {'who': 'المحل', 'mine': false, 'left': '', 'pct': 50, 'late': false, 'text': 'الدور على المحل'}, 'evidence': {'before': null, 'after': null, 'photos': 0}, 'now': null, 'timeline': [], 'calls': []});
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('case_complain'))); await settle(t, 3);
    await t.tap(find.byKey(const Key('complain_quality'))); await settle(t, 5);
    final c = server.where('POST', '/api/requests/r1/complain').toList(); expect(c.length, 1); expect(c.first.$3['category'], 'quality');
    expect(find.text('الدور على المحل'), findsOneWidget);
    expect(find.byKey(const Key('af_evidence')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الأدلة: منزلق قبل/بعد مع ختم الفني ووقته وموقعه', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/af/r1', {'id': 'r1', 'role': 'm', 'title': 'شكوى', 'status': 'open', 'step': 1, 'steps': ['فتح', 'المحل', 'المشرف', 'المالك', 'إغلاق'], 'complaint': null,
      'turn': {'who': 'المحل', 'mine': false, 'left': '', 'pct': 50, 'late': false, 'text': 'الدور على المحل'},
      'evidence': {'before': {'n': 1, 'video': false, 'path': '/api/requests/r1/photo/0', 'at': 1}, 'after': {'name': 'cp-x.jpg', 'at': 1700000000000, 'geo': {'lat': 21.5, 'lng': 39.2}, 'by': 'سعيد'}, 'photos': 2},
      'now': null, 'timeline': [], 'calls': []});
    await t.pumpWidget(const MaterialApp(home: AfFileScreen(requestId: 'r1')));
    await settle(t, 4);
    expect(find.byKey(const Key('af_slider')), findsOneWidget);
    expect(t.getSize(find.byKey(const Key('af_slider'))).width, greaterThan(250), reason: 'المنزلق ملأ العرض');
    expect(find.textContaining('صوّرها سعيد'), findsOneWidget); expect(find.textContaining('الموقع محفوظ'), findsOneWidget);
    await t.drag(find.byKey(const Key('af_slider')), const Offset(80, 0)); await t.pump();
    await closeApp(t);
  });
}
