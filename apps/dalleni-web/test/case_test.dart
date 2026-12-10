// ملف المشكلة وتقرير الفني وسؤال «انحلت؟»
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/case_screen.dart';
import 'package:fanni/ui/closing_report.dart';
import 'package:fanni/ui/net/people_list.dart';
import 'package:fanni/ui/net/person_card.dart';
import 'package:fanni/voice.dart';
import 'helpers.dart';

Map<String, dynamic> caseData({String role = 's', List money = const [], bool sendTech = false}) => {
      'id': 'r1', 'role': role, 'title': 'ملف #r1 · مكيفات',
      'header': {'visits': 4, 'techs': 4, 'days': 4, 'complaint': 'شكوى مفتوحة', 'with': 'المحل'},
      'items': [
        {'id': 'v1', 'type': 'sys', 'text': 'الزيارة 1 · سعيد', 'at': 1},
        {'id': 'rp', 'type': 'report', 'from': 'worker', 'name': 'خالد · فني', 'result': 'half', 'resultName': 'نصف الحل', 'fault': 'تسريب', 'text': 'باقي الغاز', 'at': 2},
        {'id': 'n1', 'type': 'note', 'from': 'shop', 'name': 'محل', 'text': 'أخصم من سعيد', 'at': 3},
      ],
      'visits': [{'n': 1, 'name': 'سعيد', 'sent': 'صوت', 'result': 'لم يُحل', 'bad': true}],
      'money': money, 'moneyKinds': ['refund', 'paid_worker'], 'team': [{'id': 'w4', 'name': 'خالد'}],
      'canSend': true, 'canNote': true, 'canSendTech': sendTech, 'canDecide': false, 'ticketId': 't1', 'calls': [{'label': 'اتصل بالعميل', 'phone': '966500000000'}],
    };

void main() {
  testWidgets('الطلب محادثة: شارة «الدور على من» وعروض بأسماء أصحابها وأسعارها وزر المحلات', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1', {...caseData(role: 'm'), 'canOps': true, 'turn': {'who': 'العميل', 'text': 'اختر أحد العروض (2)', 'hot': true}, 'items': [
      {'id': 'open', 'type': 'msg', 'from': 'customer', 'name': 'نورة (العميل)', 'text': 'سخان خربان', 'at': 1},
      {'id': 'o1', 'type': 'offer', 'from': 'worker', 'workerId': 'w1', 'name': 'سعيد · فني', 'price': 50, 'shopName': 'محل البرودة', 'rating': 4.7, 'ratingCount': 3, 'jobs': 9, 'chosen': false, 'text': 'عرض 50 ريال', 'at': 2},
      {'id': 'o2', 'type': 'offer', 'from': 'worker', 'workerId': 'w2', 'name': 'فهد · فني', 'price': 80, 'shopName': null, 'chosen': false, 'text': 'عرض 80 ريال', 'at': 3},
    ]});
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    expect(find.text('الدور على العميل: اختر أحد العروض (2)'), findsOneWidget);
    expect(find.text('سعيد · فني'), findsOneWidget); expect(find.text('عرض 50 ريال'), findsOneWidget);
    expect(find.textContaining('محله: محل البرودة · ★ 4.7 (3)'), findsOneWidget);
    expect(find.text('عرض 80 ريال'), findsOneWidget); expect(find.textContaining('بلا محل'), findsOneWidget);
    expect(find.byKey(const Key('case_ops')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الملف: الترويسة والتقرير والملاحظة، وإرسال ملاحظة داخلية، وتبويبا الزيارات والمال', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1', caseData(sendTech: true));
    server.json('POST', '/api/me/case/r1/msg', caseData());
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    expect(find.text('الزيارات 4'), findsOneWidget);
    expect(find.byKey(const Key('case_with')), findsOneWidget);
    expect(find.textContaining('نصف الحل'), findsWidgets);
    expect(find.text('ملاحظة داخلية · محل'), findsOneWidget);
    expect(find.byKey(const Key('case_send_tech')), findsOneWidget);
    await t.tap(find.byKey(const Key('case_note')));
    await t.enterText(find.byKey(const Key('case_text')), 'تأكدت');
    await t.tap(find.byKey(const Key('case_send')));
    await settle(t, 4);
    expect(server.where('POST', '/api/me/case/r1/msg').single.$3, {'text': 'تأكدت', 'note': true});
    await t.tap(find.byKey(const Key('case_tab_1')));
    await settle(t, 2);
    expect(find.byKey(const Key('case_timeline')), findsOneWidget);
    await t.tap(find.byKey(const Key('case_tab_2')));
    await settle(t, 2);
    expect(find.text('سعيد'), findsOneWidget);
    await t.tap(find.byKey(const Key('case_tab_3')));
    await settle(t, 2);
    expect(find.byKey(const Key('case_money_paid_worker')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('المال: «استلمته» يؤكد المبلغ', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1', caseData(role: 'c', money: [{'id': 'y1', 'kind': 'refund', 'text': 'سُجّل ردّ 50 ريال للعميل', 'confirmed': false, 'needsMe': true}]));
    server.json('POST', '/api/me/case/r1/money/y1', caseData(role: 'c'));
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('case_tab_3')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('case_got_y1')));
    await settle(t, 4);
    expect(server.where('POST', '/api/me/case/r1/money/y1').length, 1);
    await closeApp(t);
  });

  testWidgets('تقرير الفني: لا يُرسل بلا صورة، ويرسل الصوت والنتيجة', (t) async {
    await setupApp(t, user: me(role: 'worker'));
    final oldPick = pickPhoto, oldStart = Voice.start, oldStop = Voice.stop;
    pickPhoto = (_) async => 'data:image/jpeg;base64,AA==';
    Voice.start = () async => true;
    Voice.stop = () async => {'data': 'data:audio/mp4;base64,AA==', 'sec': 7};
    addTearDown(() { pickPhoto = oldPick; Voice.start = oldStart; Voice.stop = oldStop; });
    server.json('POST', '/api/worker/requests/q7/closing', {'id': 'q7'});
    await t.binding.setSurfaceSize(const Size(500, 1200));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(const MaterialApp(home: ClosingReportScreen(requestId: 'q7')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('closing_send')));
    await settle(t, 2);
    expect(server.where('POST', '/api/worker/requests/q7/closing'), isEmpty);
    await t.tap(find.byKey(const Key('closing_photo')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('mic')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('mic')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('res_half')));
    await t.tap(find.byKey(const Key('closing_send')));
    await settle(t, 4);
    final body = jsonDecode(jsonEncode(server.where('POST', '/api/worker/requests/q7/closing').single.$3)) as Map;
    expect(body['result'], 'half');
    expect(body['sec'], 7);
    expect(body['photo'], isNotNull);
    expect(body['voice'], isNotNull);
    await closeApp(t);
  });

  testWidgets('بطاقة الدعوة: مرحلتها وشريط الرحلة، واختيار السبب والموعد من البطاقة', (t) async {
    await setupApp(t, user: me());
    final now = DateTime.now().millisecondsSinceEpoch;
    final data = {'role': 'shop', 'reasons': ['لم يرد', 'يبغى شرح'], 'items': [{'id': 'v1', 'name': 'محل النور', 'phone': '966555000001', 'state': 'sent', 'inviteId': 'v1', 'wa': 'https://wa.me/966555000001', 'stage': 'sent', 'since': now - 3 * 86400000, 'reason': null, 'next': null, 'log': [], 'origin': 'invite', 'originText': 'جاء من دعوة أرسلها المدير', 'events': [{'t': now - 3 * 86400000, 'text': 'أُرسل الرابط'}], 'info': [['المدينة', 'جدة']]}]};
    server.json('GET', '/api/admin/people/shop', data);
    server.json('POST', '/api/admin/invites/v1/follow', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'shop'))));
    await settle(t, 4);
    expect(find.byType(JourneyBar), findsOneWidget);          // رحلة المدعو حتى «قبض»
    expect(find.text('الخطوة التالية'), findsOneWidget);
    expect(find.text('فتح'), findsOneWidget);                 // سطر واحد مقروء بدل ست كلمات صغيرة
    expect(find.byKey(const Key('origin_v1')), findsOneWidget);   // تمييز: من دعوة أم سجّل بنفسه
    await t.tap(find.byKey(const Key('who_v1')));                 // الضغط على الاسم يفتح التفاصيل
    await settle(t, 4);
    expect(find.byKey(const Key('who_sheet')), findsOneWidget);
    expect(find.textContaining('جاء من دعوة'), findsWidgets);
    expect(find.textContaining('أُرسل الرابط'), findsOneWidget);
    await t.tapAt(const Offset(5, 5));
    await settle(t, 3);
    expect(find.byKey(const Key('fw_why_v1')), findsNothing);       // الثانوي مطوي تحت «المزيد»
    expect(find.byKey(const Key('next_v1')), findsOneWidget);       // والزر الكبير ظاهر
    await openMore(t, 'v1');
    await t.tap(find.byKey(const Key('fw_why_v1')));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('why_يبغى شرح')));   // اختيار السبب يحفظ مباشرة
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/invites/v1/follow').single.$3, {'reason': 'يبغى شرح', 'nextDays': 1});
    await closeApp(t);
  });

  testWidgets('تحكّم: عهدته وبدلاؤه، والإيقاف بسبب، والحذف مغلق قبل التسليم', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': [], 'items': [{'id': 'p1', 'name': 'محل أ', 'phone': '966500001001', 'state': 'linked', 'origin': 'direct', 'events': []}]});
    server.json('GET', '/api/admin/control/shop/p1', {'name': 'محل أ', 'status': 'active', 'canDelete': false, 'actions': ['suspend', 'delete'], 'holds': [{'key': 'team', 'label': 'فنيون في فريقه', 'n': 2, 'blocking': true}], 'replacements': [{'kind': 'team', 'title': 'انقل فنييه إلى', 'items': [{'id': 'p2', 'name': 'محل ب', 'why': '1 كم'}]}], 'history': []});
    server.json('POST', '/api/admin/control/shop/p1', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'shop'))));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('control_p1')));
    await settle(t, 5);
    expect(find.byKey(const Key('give_team_p2')), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('ctl_delete')));
    expect(t.widget<OutlinedButton>(find.byKey(const Key('ctl_delete'))).onPressed, isNull);
    await t.ensureVisible(find.byKey(const Key('ctl_suspend')));
    await t.tap(find.byKey(const Key('ctl_suspend')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('why_0')));
    await settle(t, 5);
    expect(server.where('POST', '/api/admin/control/shop/p1').single.$3, {'action': 'suspend', 'reason': 'شكاوى العملاء'});
    await closeApp(t);
  });

  testWidgets('حذف محل بفريقه: خيار نقل الفنيين لأقرب محل يظهر ويُرسل moveTeam', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': [], 'items': [{'id': 'p1', 'name': 'محل أ', 'phone': '966500001001', 'state': 'linked', 'origin': 'direct', 'events': []}]});
    server.json('GET', '/api/admin/control/shop/p1', {'name': 'محل أ', 'status': 'active', 'canDelete': false, 'canForce': true, 'actions': ['suspend', 'delete'], 'holds': [{'key': 'team', 'label': 'فنيون في فريقه', 'n': 2, 'blocking': true}],
      'replacements': [], 'history': [], 'nearest': {'id': 'p2', 'name': 'محل ب', 'km': 3.2}});
    server.json('POST', '/api/admin/control/shop/p1', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'shop'))));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('control_p1')));
    await settle(t, 5);
    await t.ensureVisible(find.byKey(const Key('ctl_force')));
    await t.tap(find.byKey(const Key('ctl_force')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('why_0')));
    await settle(t, 4);
    expect(find.byKey(const Key('force_move')), findsOneWidget);
    expect(find.textContaining('احذفه وانقل فنييه إلى محل ب'), findsOneWidget);
    await t.tap(find.byKey(const Key('force_move')));
    await settle(t, 4);
    final b = server.where('POST', '/api/admin/control/shop/p1').single.$3;
    expect(b['force'], true); expect(b['moveTeam'], true); expect(b['action'], 'delete');
    await closeApp(t);
  });

  testWidgets('شخص بلا إجراء: زر «ماذا تفعل معه؟» يخيّر بين إعادة الدعوة والإخفاء، وكلاهما بسبب', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': [], 'hiddenCount': 1, 'items': [{'id': 'pn1', 'name': 'محل اللوحة', 'phone': '966555000009', 'state': 'panel', 'origin': 'direct', 'wa': null, 'events': []}]});
    server.json('POST', '/api/admin/people/shop/pn1/decide', {'role': 'shop', 'items': []});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'shop'))));
    await settle(t, 4);
    expect(find.byKey(const Key('toggle_hidden')), findsOneWidget);
    await t.tap(find.byKey(const Key('decide_pn1')));
    await settle(t, 3);
    expect(find.byKey(const Key('decide_sheet_pn1')), findsOneWidget);
    expect(find.textContaining('تجربة للزر'), findsOneWidget);       // من أسباب إعادة الدعوة
    await t.tap(find.byKey(const Key('hide_why_0')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/people/shop/pn1/decide').single.$3, {'kind': 'hide', 'reason': 'يرفض العمل معنا'});
    await closeApp(t);
  });

  testWidgets('الإرسال لا يُسجَّل إلا بتأكيد صاحبه، ويمكنه التراجع عن علامة «أُرسلت»', (t) async {
    await setupApp(t, user: me());
    final now = DateTime.now().millisecondsSinceEpoch;
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': [], 'items': [{'id': 'v1', 'name': 'محل النور', 'phone': '966555000001', 'state': 'sent', 'inviteId': 'v1', 'wa': 'https://wa.me/966555000001', 'stage': 'sent', 'since': now, 'origin': 'invite', 'log': []}]});
    server.json('POST', '/api/admin/invites/v1/sent', {'ok': true});
    server.json('POST', '/api/admin/invites/v1/follow', {'ok': true});
    server.json('POST', '/api/admin/invites/v1/unsent', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'shop'))));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('next_v1')));
    await settle(t, 4);
    expect(find.byKey(const Key('sent_dialog')), findsOneWidget);       // يسأل: هل أرسلتها فعلاً؟
    await t.tap(find.byKey(const Key('sent_no')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/invites/v1/sent'), isEmpty); // «لا» لا يسجّل شيئاً
    await openMore(t, 'v1');
    await t.tap(find.byKey(const Key('unsent_v1')));
    await settle(t, 4);
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/invites/v1/unsent'), hasLength(1));
    await closeApp(t);
  });

  testWidgets('طلب انضمام فني: يظهر بحالة «سجّل بنفسه» ويوثَّق من زر البطاقة', (t) async {
    await setupApp(t, user: me());
    final now = DateTime.now().millisecondsSinceEpoch;
    server.json('GET', '/api/admin/people/worker', {'role': 'worker', 'reasons': [], 'items': [{'id': 'w7', 'workerId': 'w7', 'name': 'فني جديد', 'phone': '966555000007', 'state': 'signup', 'inviteId': null, 'wa': null, 'origin': 'signup', 'originText': 'سجّل بنفسه من التطبيق', 'events': [{'t': now, 'text': 'سجّل المحل بنفسه'}], 'info': [['الحرفة', 'تكييف']]}]});
    server.json('POST', '/api/admin/workers/w7/verify', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'worker'))));
    await settle(t, 4);
    expect(find.byKey(const Key('sum_wait')), findsOneWidget);
    expect(find.text('سجّل بنفسه'), findsOneWidget);
    await t.tap(find.byKey(const Key('approve_w7')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('signup_confirm')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/workers/w7/verify'), hasLength(1));
    await closeApp(t);
  });

  testWidgets('بطاقة الدعوة: «سجّل؟ اربطه» يعرض المسجلين الجدد الأرجح أولاً ويربط الاختيار', (t) async {
    await setupApp(t, user: me());
    final now = DateTime.now().millisecondsSinceEpoch;
    final item = {'id': 'v1', 'name': 'رقمي Stc', 'phone': '966550688470', 'state': 'opened', 'inviteId': 'v1', 'wa': 'https://wa.me/966550688470', 'stage': 'opened', 'since': now, 'reason': null, 'next': null, 'log': [],
      'candidates': [{'id': 'u9', 'name': 'Maryem M', 'email': 'm@x.com', 'at': now, 'match': 'weak'}, {'id': 'u8', 'name': 'آخر', 'email': 'o@x.com', 'at': now - 1, 'match': 'none'}]};
    server.json('GET', '/api/admin/people/supervisor', {'role': 'supervisor', 'reasons': ['لم يرد'], 'items': [item]});
    server.json('POST', '/api/admin/invites/v1/link-user', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'supervisor'))));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('fw_link_v1')));
    await settle(t, 4);
    expect(find.textContaining('على الأرجح'), findsOneWidget);
    expect(t.getTopLeft(find.byKey(const Key('fw_cand_u9'))).dy, lessThan(t.getTopLeft(find.byKey(const Key('fw_cand_u8'))).dy));
    await t.tap(find.byKey(const Key('fw_cand_u9')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/invites/v1/link-user').single.$3, {'userId': 'u9'});
    await closeApp(t);
  });

  testWidgets('بطاقات الإجراءات: الفاتورة بزري العميل، وأحداث النظام مطويّة، وشريط الدور ينفّذ بضغطة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1', {...caseData(role: 'c'), 'canNote': false, 'items': [
      {'id': 'open', 'type': 'msg', 'from': 'customer', 'name': 'أنا', 'text': 'المكيف ما يبرد', 'at': 1, 'mine': true},
      {'id': 'e1', 'type': 'sys', 'ev': 'inspecting', 'text': 'بدأ الكشف', 'at': 2},
      {'id': 'e2', 'type': 'sys', 'ev': 'inspecting', 'text': 'يعاين الوحدة الخارجية', 'at': 3},
      {'id': 'e3', 'type': 'sys', 'ev': 'quoted', 'amount': 120, 'text': 'أرسل الفني فاتورة', 'at': 4},
    ], 'acts': [
      {'key': 'bill_ok', 'label': 'أوافق على الفاتورة 120 ريال', 'kind': 'primary', 'endpoint': '/api/requests/r1/bill', 'body': {'approve': true}, 'card': 'quoted'},
      {'key': 'bill_no', 'label': 'أرفض', 'kind': 'danger', 'endpoint': '/api/requests/r1/bill', 'body': {'approve': false}, 'card': 'quoted', 'confirm': 'ترفض؟'},
      {'key': 'af', 'label': 'متابعة شكواي', 'kind': 'secondary', 'open': 'af'},
    ]});
    server.json('POST', '/api/requests/r1/bill', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    expect(find.text('فاتورة: 120 ريال'), findsOneWidget);
    expect(find.byKey(const Key('case_sysg_0')), findsOneWidget, reason: 'حدثان متتاليان مطويّان');
    expect(find.text('بدأ الكشف'), findsNothing);
    await t.tap(find.byKey(const Key('case_sysg_0'))); await t.pump();
    expect(find.text('بدأ الكشف'), findsOneWidget);
    expect(find.byKey(const Key('case_actbar')), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('case_actbar')), matching: find.byKey(const Key('act_bill_ok'))), findsNothing, reason: 'أزرار البطاقة داخلها لا في الشريط');
    await t.tap(find.byKey(const Key('act_bill_ok'))); await settle(t, 4);
    expect(server.where('POST', '/api/requests/r1/bill').single.$3, {'approve': true});
    await t.tap(find.byKey(const Key('case_tab_1'))); await settle(t, 2);
    expect(find.byKey(const Key('case_timeline')), findsOneWidget);
    expect(find.text('الكشف والفاتورة'), findsOneWidget);
    await closeApp(t);
  });
}
