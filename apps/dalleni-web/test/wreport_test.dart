// بلاغ الفني من داخل الطلب: زر «بلّغ عن مشكلة» يفتح التصنيفات ويرسل، وشريط البلاغ أعلى الطلب
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/case_screen.dart';
import 'helpers.dart';

Map<String, dynamic> view({Map<String, dynamic>? report, List<Map<String, dynamic>> acts = const []}) => {
      'id': 'r1', 'role': 't', 'title': 'ملف #r1 · مكيفات', 'header': {'visits': 1, 'techs': 1, 'days': 1},
      'items': [], 'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'canSend': true, 'canNote': false, 'calls': [], 'acts': acts,
      'reportCats': {'unpaid': 'العميل لم يدفع', 'unsafe': 'الموقع غير آمن', 'other': 'أخرى'}, 'workerReport': report,
    };

void main() {
  testWidgets('الفني: «بلّغ عن مشكلة» ← «العميل لم يدفع» يُرسل من الطلب، ثم يظهر الشريط', (t) async {
    await setupApp(t, user: me(role: 'worker'));
    server.json('GET', '/api/me/case/r1', view(acts: [{'key': 'wreport', 'label': 'بلّغ عن مشكلة', 'icon': 'flag', 'kind': 'secondary', 'open': 'wreport', 'rid': 'r1', 'endpoint': '/api/worker/requests/r1/report'}]));
    server.json('GET', '/api/me/case/r1/dm', {'me': 't.w1', 'people': []});
    server.json('POST', '/api/worker/requests/r1/report', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('act_wreport')));
    await settle(t, 2);
    expect(find.text('العميل لم يدفع'), findsOneWidget);
    await t.enterText(find.byKey(const Key('wr_text')), 'رفض يدفع');
    server.json('GET', '/api/me/case/r1', view(report: {'open': true, 'category': 'العميل لم يدفع', 'text': 'رفض يدفع'}));
    await t.tap(find.byKey(const Key('wr_send')));
    await settle(t, 4);
    final b = server.where('POST', '/api/worker/requests/r1/report').first.$3;
    expect(b['category'], 'unpaid'); expect(b['text'], 'رفض يدفع');
    expect(find.byKey(const Key('case_wreport')), findsOneWidget);
    await closeApp(t);
  });
}
