// «ملف الإجراء»: القائمة والملف وبطاقة «المطلوب الآن»
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/af_screen.dart';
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
        {'key': 'compensate', 'label': 'تعويض العميل من حصتك', 'sub': 'حتى 150 ريال', 'disabled': false, 'star': true, 'starWhy': 'تقييم منخفض', 'endpoint': '/api/partner/x/tickets/t1/resolve', 'body': {'action': 'compensate'}, 'needs': 'amount', 'max': 150},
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
    await t.enterText(find.byKey(const Key('af_amount')), '40');
    await t.ensureVisible(find.byKey(const Key('af_go'))); await t.tap(find.byKey(const Key('af_go'))); await settle(t, 4);
    final c = server.where('POST', '/api/partner/x/tickets/t1/resolve').toList(); expect(c.length, 1); expect(c.first.$3['amount'], 40); expect(c.first.$3['action'], 'compensate');
    await closeApp(t);
  });
}
