// رضا العميل (2026-12-10): بطاقة الإغلاق باسم من أغلق داخل الطلب، وسؤال «هل أنت راضٍ؟» للعميل،
// ولون كل طلب في قائمة المالك مع تبويب «غير راضٍ»
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/case_screen.dart';
import 'package:fanni/ui/request_screen.dart';
import 'helpers.dart';

Map<String, dynamic> caseView({required String role, List<Map<String, dynamic>> acts = const [], Map<String, dynamic>? sat}) => {
      'id': 'r1', 'role': role, 'title': 'ملف #r1 · سباكة', 'header': {'visits': 0, 'techs': 0, 'days': 2},
      'items': [
        {'id': 'e1', 'type': 'sys', 'ev': 'cancelled', 'actor': {'side': 'm', 'name': 'محمد', 'role': 'المالك'}, 'text': role == 'c' ? 'أُغلق طلبك: لا فني متاح' : 'أغلق الطلب محمد (المالك): لا فني متاح', 'at': 1},
        if (role != 'c') {'id': 'e2', 'type': 'sys', 'ev': 'sat', 'actor': {'side': 'c', 'name': 'هند', 'role': 'العميل'}, 'text': 'قال العميل: غير راضٍ: «انتظرت يومين»', 'at': 2},
      ],
      'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'canSend': true, 'canNote': role != 'c', 'calls': [], 'acts': acts, 'sat': sat,
    };

void main() {
  testWidgets('العميل: بطاقة الإغلاق ثم «هل أنت راضٍ؟» بزرين تحتها', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1', caseView(role: 'c', acts: [
      {'key': 'sat_yes', 'label': 'راضٍ', 'icon': 'ok', 'kind': 'primary', 'endpoint': '/api/requests/r1/satisfaction', 'body': {'ok': true}, 'card': 'cancelled'},
      {'key': 'sat_no', 'label': 'غير راضٍ', 'icon': 'no', 'kind': 'danger', 'endpoint': '/api/requests/r1/satisfaction', 'body': {'ok': false}, 'card': 'cancelled'},
    ]));
    server.json('GET', '/api/me/case/r1/dm', {'me': 'c', 'people': []});
    server.json('POST', '/api/requests/r1/satisfaction', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    expect(find.byKey(const Key('card_e1')), findsOneWidget);
    expect(find.text('أُغلق الطلب'), findsOneWidget);
    expect(find.byKey(const Key('sat_ask')), findsOneWidget);
    await t.tap(find.text('راضٍ').last);
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/r1/satisfaction').first.$3['ok'], true);
    await closeApp(t);
  });

  testWidgets('المالك: رضا العميل أحمر أعلى الطلب، وكل إجراء بطاقة باسم منفّذه', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}));
    server.json('GET', '/api/me/case/r1', caseView(role: 'm', sat: {'level': 'red', 'label': 'غير راضٍ', 'why': ['قال العميل: غير راضٍ «انتظرت يومين»']}));
    server.json('GET', '/api/me/case/r1/dm', {'me': 'm', 'people': []});
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    expect(find.byKey(const Key('case_sat')), findsOneWidget);
    expect(find.textContaining('رضا العميل: غير راضٍ'), findsOneWidget);
    expect(find.text('نفّذه: محمد (المالك)'), findsOneWidget);
    expect(find.text('نفّذه: هند (العميل)'), findsOneWidget);
    expect(find.byKey(const Key('sat_ask')), findsNothing, reason: 'السؤال للعميل وحده');
    await closeApp(t);
  });

  testWidgets('شاشة طلب العميل المغلق: سبب الإغلاق، و«غير راضٍ» يطلب سطراً ثم يرسل', (t) async {
    await setupApp(t, user: me());
    final r = {...request(status: 'cancelled'), 'satAsk': true, 'closeNote': 'لا فني متاح في حيّك الآن'};
    server.json('GET', '/api/requests/q1', r);
    server.json('POST', '/api/requests/q1/satisfaction', {...r, 'satAsk': false, 'satisfaction': {'ok': false}});
    await t.pumpWidget(const MaterialApp(home: RequestScreen(requestId: 'q1')));
    await settle(t, 4);
    expect(find.byKey(const Key('close_note')), findsOneWidget);
    expect(find.byKey(const Key('sat_card')), findsOneWidget);
    await t.tap(find.byKey(const Key('sat_no')));
    await settle(t, 2);
    await t.enterText(find.byKey(const Key('sat_note')), 'انتظرت يومين');
    await t.tap(find.byKey(const Key('sat_send')));
    await settle(t, 4);
    final b = server.where('POST', '/api/requests/q1/satisfaction').first.$3;
    expect(b['ok'], false); expect(b['note'], 'انتظرت يومين');
    expect(find.byKey(const Key('sat_done')), findsOneWidget);
    await closeApp(t);
  });
}
