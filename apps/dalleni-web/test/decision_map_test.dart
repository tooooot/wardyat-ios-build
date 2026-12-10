// خريطة القرارات: الخطوات من الخادم، والاحتمالات، والقرار الصائب لكل دور، ومرشِّح الدور، وأعداد الرضا
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/decision_map.dart';
import 'helpers.dart';

Map<String, dynamic> mapJson() => {
      'who': {'c': 'العميل', 't': 'الفني', 's': 'المحل', 'a': 'المشرف', 'm': 'المالك', 'sys': 'النظام'},
      'total': 26, 'colors': {'green': 2, 'amber': 1, 'red': 7, 'grey': 16}, 'gaps': 1,
      'review': [{'id': 'q1', 'who': 'عميل · كهرباء', 'what': 'ألغى بعد 30 دقيقة', 'level': 'red', 'critique': 'لا كهربائي مسجّل', 'fix': 'haggle'}],
      'cases': [
        {'id': 'haggle', 'who': 'c', 'title': 'العميل يساوم على السعر', 'seen': 'محادثة حقيقية', 'today': 'لا عرض مضاد', 'gap': 'لا قرار في الكود', 'decide': 'عرض مضاد؟', 'best': {'t': 'لا تساوم في المحادثة'}},
        {'id': 'ignore', 'who': 't', 'title': 'لم يقدّم أحد عرضاً', 'today': 'كان يعيد الإشعار', 'fixed': 'أُصلح', 'best': {'s': 'اتصل بفنييك'}},
      ],
      'steps': [
        {'id': 'direct', 'n': 2, 'title': 'النظام يبحث عن فني قريب', 'who': ['sys'], 'wait': 'لحظي', 'what': 'فني متصل ضمن 12 كم', 'now': 0,
          'ways': [{'if': 'الفنيون القريبون كلهم مشغولون', 'then': 'يذهب للمحلات', 'who': 'sys', 'tone': 'warn', 'src': 'engine'}], 'best': {'t': 'ابقَ متصلاً'}},
        {'id': 'waiting', 'n': 5, 'title': 'الطلب ينتظر فنياً', 'who': ['s', 'a', 'm'], 'wait': 'المحل ← المشرف ← المالك', 'what': 'سلّم المسؤولية', 'now': 2,
          'ways': [{'if': 'المحل أرسل فنياً', 'then': 'مُسند', 'who': 's', 'tone': 'ok', 'src': 'tasks'}], 'best': {'s': 'أرسل أي فني من فريقك', 'm': 'وسّع البحث مرة واحدة'}},
      ],
    };

void main() {
  testWidgets('خريطة القرارات: الاحتمالات والقرار الصائب، ومرشِّح المالك يُظهر قراره وحده', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}));
    server.json('GET', '/api/admin/decision-map', mapJson());
    await t.pumpWidget(const MaterialApp(home: DecisionMapScreen()));
    await settle(t, 4);
    expect(find.byKey(const Key('dm_case_haggle')), findsOneWidget, reason: 'أحوال الناس أولاً');
    expect(find.byKey(const Key('dm_gap_haggle')), findsOneWidget);
    expect(find.byKey(const Key('dm_fixed_ignore')), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('dm_view_review')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('dm_view_review')));
    await settle(t, 2);
    expect(find.byKey(const Key('dm_rev_q1')), findsOneWidget);
    expect(find.text('الحل: عرض مضاد؟'), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('dm_view_steps')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('dm_view_steps')));
    await settle(t, 2);
    expect(find.byKey(const Key('dm_step_direct')), findsOneWidget);
    expect(find.byKey(const Key('dm_now_waiting')), findsOneWidget);
    expect(find.text('7'), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('dm_role_m')));
    await t.tap(find.byKey(const Key('dm_role_m')));
    await settle(t, 2);
    expect(find.byKey(const Key('dm_step_direct')), findsNothing, reason: 'خطوة لا شأن للمالك بها');
    expect(find.text('إذا المحل أرسل فنياً'), findsOneWidget);
    expect(find.text('وسّع البحث مرة واحدة'), findsOneWidget);
    expect(find.text('أرسل أي فني من فريقك'), findsNothing);
    await closeApp(t);
  });
}
