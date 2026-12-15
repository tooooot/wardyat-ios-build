import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/api.dart';
import 'helpers.dart';

const _names = {'owner': 'المالك', 'area': 'مشرف منطقة', 'ops': 'مدير التشغيل', 'disputes': 'مشرف النزاعات', 'quality': 'مراقب الجودة', 'marketer': 'مسوّق ميداني', 'finance': 'موظف إدارة (المال)'};

Future<void> staffApp(WidgetTester t, {String role = 'ops', bool launcherWorks = true, List<Map<String, dynamic>>? alerts, Map<String, dynamic>? journey}) async {
  final u = me(staff: {'role': role, 'roleName': _names[role]});
  await setupApp(t, user: u, staffMode: true, launcherWorks: launcherWorks);
  server.json('GET', '/api/me', u);
  server.json('GET', '/api/admin/overview', {'alerts': 2, 'manualPending': 3});
  server.json('GET', '/api/admin/team', {'root': {'id': 'root', 'kind': 'owner', 'name': 'م', 'status': 'linked', 'kids': []}, 'summary': {'total': 0, 'linked': 0, 'pending': 0, 'week': 0}});
  server.json('GET', '/api/admin/actions', {'cards': [
    {'key': 'stuck', 'icon': 'assignment_late', 'title': 'طلبات تحتاج تدخلك', 'count': 2, 'go': 'alerts', 'sev': 'critical', 'tops': ['طلب مكيفات بلا ترشيح']},
  ]});
  server.json('GET', '/api/admin/alerts', {'items': alerts ?? [
    {'key': 'stuck:q1', 'sev': 'critical', 'title': 'طلب مكيفات بلا ترشيح منذ 35 دقيقة', 'detail': 'لا يوجد مرشحون', 'customerPhone': '966507000001', 'craft': 'مكيفات', 'kind': 'stuck', 'requestId': 'q1'},
    {'key': 'dispute:d1', 'sev': 'critical', 'title': 'نزاع جديد', 'detail': 'كسر القطعة', 'customerPhone': '966507000002', 'workerPhone': '966555000111', 'kind': 'dispute', 'requestId': 'q2'},
    {'key': 'disk', 'sev': 'warn', 'title': 'مساحة السيرفر قليلة: 900 ميجا', 'detail': 'قد تتوقف الخدمات', 'kind': 'system'},
  ]});
  server.json('GET', '/api/admin/customers', {'total': 3, 'districts': [{'id': 'd1', 'name': 'الروضة', 'count': 2}, {'id': 'd5', 'name': 'الحمراء', 'count': 1}], 'items': [
    {'userId': 'u1', 'name': 'محمد', 'phone': '966500001111', 'requests': 3, 'lastAt': 1, 'lastStatus': 'done', 'craft': 'ac', 'districtId': 'd1', 'district': 'الروضة'},
    {'userId': 'u2', 'name': '', 'phone': '966500002222', 'requests': 1, 'lastAt': 1, 'lastStatus': 'searching', 'craft': 'plumbing', 'districtId': 'd1', 'district': 'الروضة'},
    {'userId': 'u3', 'name': 'نورة', 'phone': null, 'requests': 2, 'lastAt': 1, 'lastStatus': 'working', 'craft': 'electric', 'districtId': 'd5', 'district': 'الحمراء'}]});
  server.json('GET', '/api/admin/dispatch-queue', {'pending': 2, 'items': [
    {'requestId': 'q1', 'craft': 'ac', 'status': 'searching', 'createdAt': DateTime.now().millisecondsSinceEpoch - 180000, 'desc': 'المكيف لا يبرد', 'items': [
      {'id': 'o1', 'shop': 'محل النور', 'phone': '966500000011', 'km': 0.4, 'sent': false, 'wa': 'https://wa.me/966500000011?text=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7'},
      {'id': 'o2', 'shop': 'مؤسسة الأمل', 'phone': '966500000012', 'km': 0.7, 'sent': false, 'wa': 'https://wa.me/966500000012?text=x'},
    ]},
  ]});
  server.json('GET', '/api/admin/convos', {'items': [
    {'phone': '966500000011', 'name': 'محل النور', 'role': 'shop', 'needsHuman': true, 'handoffReason': 'سؤال عن الأرباح', 'lastAt': 1, 'last': 'كم النسبة؟', 'lastBy': 'user'},
    {'phone': '966555000999', 'name': '', 'role': 'worker', 'needsHuman': false, 'lastAt': 1, 'last': 'تم', 'lastBy': 'bot'},
  ]});
  server.json('GET', '/api/admin/convos/966500000011', {'phone': '966500000011', 'needsHuman': true, 'handoffReason': 'سؤال عن الأرباح', 'msgs': [
    {'r': 'bot', 't': 'السلام عليكم، عندنا عميل قريب', 'at': 1}, {'r': 'user', 't': 'كم النسبة؟', 'at': 2}]});
  server.json('GET', '/api/admin/requests', {'items': [
    {'id': 'q1', 'craft': 'ac', 'status': 'searching', 'createdAt': DateTime.now().millisecondsSinceEpoch - 600000, 'desc': 'المكيف لا يبرد', 'customerPhone': '966507000001', 'disputes': [], 'recruit': {'have': 1, 'min': 5, 'district': null}},
    {'id': 'q2', 'craft': 'plumbing', 'status': 'done', 'createdAt': DateTime.now().millisecondsSinceEpoch - 7200000, 'desc': 'تغيير خلاط', 'customerPhone': '966507000002', 'disputes': [{'id': 'd1', 'text': 'كسر القطعة', 'resolved': false}]},
  ]});
  server.json('GET', '/api/admin/workers', {'items': [
    {'id': 'w1', 'name': 'وليد', 'craft': 'plumbing', 'phone': '966555000111', 'verified': true, 'jobs': 4, 'rating': 4.8, 'ratingCount': 5, 'shopName': 'مؤسسة النور'},
    {'id': 'w2', 'name': 'عادل', 'craft': 'ac', 'phone': '966555000222', 'verified': false, 'jobs': 0, 'rating': 0, 'ratingCount': 0, 'worksFor': 'محل الأمل'},
  ]});
  server.json('GET', '/api/admin/people/worker', {'role': 'worker', 'reasons': [], 'items': [
    {'id': 'w2', 'workerId': 'w2', 'name': 'عادل', 'phone': '966555000222', 'state': 'signup', 'origin': 'signup', 'inviteId': null, 'wa': null, 'verified': false, 'noShop': false, 'jobs': 0, 'rating': null, 'craftName': 'تكييف'},
    {'id': 'w1', 'workerId': 'w1', 'name': 'وليد', 'phone': '966555000111', 'state': 'linked', 'origin': 'direct', 'inviteId': null, 'wa': 'https://wa.me/966555000111', 'verified': true, 'noShop': false, 'jobs': 4, 'rating': 4.8, 'shopName': 'مؤسسة النور', 'craftName': 'سباكة'},
  ]});
  if (journey != null) server.json('GET', '/api/admin/journey', journey);
  await openApp(t);
}

/// واتساب والمحادثات في «المزيد» ← «الوارد»
Future<void> goTab(WidgetTester t, String label) async {
  if (label == 'واتساب' || label == 'المحادثات') {
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t, 5);
    await tapTool(t, label);
  } else {
    await t.tap(nav(label));
  }
}

/// «اليوم» هو الرئيسية؛ التنبيهات التفصيلية تُفتح من بطاقة «طلبات تحتاج تدخلك»
Future<void> openAlerts(WidgetTester t) async {
  await t.tap(find.byKey(const Key('act_stuck')));
  await settle(t, 5);
}

/// «الأشخاص» تجمع الفنيين والمسجلين والعملاء بشرائح؛ الفنيون الافتراضي
Future<void> goPeople(WidgetTester t, String seg) async {
  await t.tap(nav('الأشخاص'));
  await settle(t, 5);
  { await t.ensureVisible(find.byKey(Key('seg_$seg'))); await t.tap(find.byKey(Key('seg_$seg'))); await settle(t, 8); }
}

/// «المزيد» ← القسم ← اللسان: ثلاث ضغطات على الأكثر
const _toolAt = {
  'غرفة التوسع': ('المكان', 'التوسع'),
  'خطة الانتشار': ('المكان', 'الانتشار'),
  'مراكز الخريطة': ('المكان', 'مراكز الخريطة'),
  'الأحياء والمحلات المسؤولة': ('المكان', 'الأحياء'),
  'مقاييس التجربة': ('المتابعة', 'المقاييس'),
  'ضبط العمالة والضمان': ('بانتظار اعتمادك', 'الضمان'),
  'مراجعة الهويات': ('بانتظار اعتمادك', 'الهويات'),
  'المالية': ('المال', 'المالية'),
  'البلاغات': ('الوارد', 'البلاغات'),
  'واتساب': ('الوارد', 'واتساب'),
  'المحادثات': ('الوارد', 'المحادثات'),
  'الفريق والأدوار': ('النظام', 'الفريق'),
};

Future<void> openTools(WidgetTester t) async {}

/// أدوات «المزيد» المسطّحة: (مفتاح الصف، اللسان داخل الصفحة إن وُجد). غيرها تحت «أدوات أخرى»
const _flatAt = <String, (String, String?)>{
  'خطة الانتشار': ('numbers', 'الانتشار'),
  'مراكز الخريطة': ('hubs', null),
  'مقاييس التجربة': ('numbers', 'المقاييس'),
  'ضبط العمالة والضمان': ('control', null),
  'مراجعة الهويات': ('approvals', 'الهويات'),
  'المالية': ('money', 'المالية'),
  'البلاغات': ('tickets', null),
  'الفريق والأدوار': ('team', null),
};

Future<void> tapTool(WidgetTester t, String label) async {
  final flat = _flatAt[label];
  if (flat != null) {
    final row = find.byKey(Key('tool_${flat.$1}'));
    await t.ensureVisible(row);
    await settle(t, 2);
    await t.tap(row);
    await settle(t, 6);
    if (flat.$2 != null) {
      final tab = find.byKey(Key('tab_${flat.$2}'));
      await t.ensureVisible(tab);
      await settle(t, 3);
      await t.tap(tab);
      await settle(t, 6);
    }
    return;
  }
  final other = find.byKey(const Key('tool_other'));
  await t.ensureVisible(other);
  await settle(t, 2);
  await t.tap(other);
  await settle(t, 4);
  final at = _toolAt[label]!;
  final sec = find.byKey(Key('sec_${at.$1}'));
  await t.ensureVisible(sec);
  await settle(t, 2);
  await t.tap(sec);
  await settle(t, 6);
  final tab = find.byKey(Key('tab_${at.$2}'));
  if (tab.evaluate().isEmpty) return; // قسم بصفحة واحدة يفتحها مباشرة
  await t.ensureVisible(tab);
  await settle(t, 3);
  await t.tap(tab);
  await settle(t, 6);
}

/// يمرّر القائمة الظاهرة حتى يُبنى العنصر (نزولاً ثم صعوداً)
Future<void> reveal(WidgetTester t, Finder f) async {
  for (final dy in [-400.0, 400.0]) {
    for (var i = 0; i < 25 && f.evaluate().isEmpty; i++) { await t.drag(find.byType(Scrollable).last, Offset(0, dy), warnIfMissed: false); await settle(t, 3); }
  }
}

/// «الأشخاص» ← «محل» ← «محلات الخريطة»
Future<void> openMapShops(WidgetTester t) async {
  server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'items': []});   // قائمة الأدوار تحمّل قبل أدواتها
  await goPeople(t, 'shops');
  await t.tap(find.byKey(const Key('people_map_shops')));
  await settle(t, 6);
}

Finder nav(String label) => find.descendant(of: find.byType(NavigationBar), matching: find.text(label));

void main() {
  opsRoomTests();
  metricsTests();
  shopsTests();
  districtsTests();
  inviteTests();
  controlTests();
  financeAdminTests();
  rolloutTests();
  expansionTests();
  ticketsAdminTests();
  hubsAdminTests();
  teamTests();
  moreByRoleTests();
  restrictedButtonsTests();
  stubCandidateTests();
  identityTests();
  testWidgets('التبويبات بحسب الدور: المالك 4، مشرف المنطقة 3', (t) async {
    for (final (role, labels, absent) in [
      ('owner', ['اليوم', 'الطلبات', 'الأشخاص'], ['الفنيون', 'المسجلون', 'العملاء']),
      ('area', ['اليوم', 'الطلبات', 'الأشخاص'], ['التنبيهات', 'واتساب', 'المحادثات', 'الفنيون', 'العملاء']),
    ]) {
      await staffApp(t, role: role);
      expect(find.text(_names[role]!), findsOneWidget, reason: role);
      for (final l in labels) { expect(nav(l), findsOneWidget, reason: '$role $l'); }
      for (final l in absent) { expect(nav(l), findsNothing, reason: '$role !$l'); }
      await closeApp(t);
    }
  });

  testWidgets('التحميل المسبق: الدخول يجلب كل صفحات الإدارة للمالك فتُفتح من المخبأ، وبحسب الدور لغيره', (t) async {
    await staffApp(t, role: 'owner');
    await settle(t, 20);
    for (final p in ['/api/admin/finance', '/api/admin/metrics', '/api/admin/shops', '/api/admin/hubs', '/api/admin/workers', '/api/admin/requests']) {
      expect(server.where('GET', p), isNotEmpty, reason: p);
    }
    expect(Api.peek('/api/admin/workers'), isNotNull);
    await closeApp(t);
    await staffApp(t, role: 'area');
    await settle(t, 20);
    expect(server.where('GET', '/api/admin/workers'), isNotEmpty);
    expect(server.where('GET', '/api/admin/finance'), isEmpty);
    await closeApp(t);
  });

  testWidgets('موظف المال: تبويب «عملي» ببطاقته بلا استدعاءات ممنوعة', (t) async {
    await staffApp(t, role: 'finance');
    await settle(t, 20);
    await t.tap(nav('عملي'));
    await settle(t, 5);
    expect(find.text('المالية'), findsOneWidget);
    expect(find.text('المواد الإعلانية'), findsNothing);
    expect(server.where('GET', '/api/admin/workers'), isEmpty);
    await closeApp(t);
  });

  testWidgets('المسجلون: «احذف الحساب» يؤكَّد ثم يُحذف', (t) async {
    await staffApp(t, role: 'owner');
    server.json('GET', '/api/admin/users', {'items': [{'id': 'u1', 'name': 'John', 'email': null, 'phone': null, 'supervisor': null, 'staffRole': null}]});
    server.json('GET', '/api/admin/districts', {'crafts': [], 'districts': []});
    server.json('POST', '/api/admin/users/u1/delete', {'ok': true});
    await goPeople(t, 'people');
    await settle(t, 10);
    await t.tap(text('John'));
    await settle(t);
    await t.tap(find.byKey(const Key('delete_u1')));
    await settle(t);
    expect(server.where('POST', '/api/admin/users/u1/delete'), isEmpty);
    await t.tap(find.byKey(const Key('delete_yes')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/users/u1/delete').single.$3, {'confirm': true});
    await closeApp(t);
  });

  testWidgets('بيئة التجربة: المالك يضغط «جرّب كعميل» فيظهر الشريط البنفسجي ثم يعود لحسابه', (t) async {
    await staffApp(t, role: 'owner');
    server.json('POST', '/api/admin/try', {'token': 'demo-tok', 'as': 'customer', 'label': 'عميل'});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t, 5);
    await t.tap(find.widgetWithText(ListTile, 'بيئة التجربة'));
    await settle(t, 5);
    expect(find.byKey(const Key('try_room')), findsOneWidget);
    await t.tap(find.byKey(const Key('try_customer')));
    await settle(t, 10);
    expect(server.where('POST', '/api/admin/try').single.$3['as'], 'customer');
    expect(text('🧪 تجربة: عميل'), findsOneWidget);
    await t.tap(find.byKey(const Key('try_back')));
    await settle(t, 10);
    expect(text('🧪 تجربة: عميل'), findsNothing);
    await closeApp(t);
  });

  testWidgets('اليوم: بطاقات الإجراءات بعدّاداتها، ولا تزول بالفتح، وتفتح شاشة الإجراء، وتختفي حين يُنفَّذ', (t) async {
    await staffApp(t, role: 'owner');
    server.json('GET', '/api/admin/actions', {'cards': [
      {'key': 'payments', 'icon': 'payments', 'title': 'حوالات تنتظر تأكيدك', 'count': 3, 'go': 'finance', 'sev': 'critical', 'tops': ['120 ريال']},
      {'key': 'support', 'icon': 'forum', 'title': 'رسائل عملاء تنتظر ردّك', 'count': 1, 'go': 'support', 'sev': 'warn', 'tops': ['منى']},
    ]});
    server.json('GET', '/api/admin/finance', {'dueFromWorkers': 0, 'pendingPayments': [], 'debtors': []});
    server.json('GET', '/api/admin/support', {'threads': []});
    await t.tap(nav('الطلبات'));
    await settle(t);
    await t.tap(nav('اليوم'));
    await settle(t, 8);
    expect(find.byKey(const Key('today_total')), findsOneWidget);
    expect(text('ينتظرك 4 إجراء'), findsOneWidget);
    expect(find.byKey(const Key('my_tasks')), findsOneWidget);                 // «مهامي الآن»: أهم المهام في بطاقة واحدة
    expect(find.byKey(const Key('my_task_payments')), findsOneWidget);
    expect(t.widget<Text>(find.descendant(of: find.byKey(const Key('act_n_payments')), matching: find.byType(Text))).data, '3');
    // فتح البطاقة لا يطفئ العدّاد
    await t.tap(find.byKey(const Key('act_support')));
    await settle(t, 5);
    expect(find.byKey(const Key('act_support')), findsNothing, reason: 'فتحت تبويب «الرسائل» الجديد لا صفحة قديمة');
    await t.tap(nav('اليوم'));
    await settle(t, 5);
    expect(find.byKey(const Key('act_support')), findsOneWidget);
    // حين يُنفَّذ الإجراء ويُحسب الخادم صفراً تختفي البطاقة وتظهر رسالة «كل شيء تمام»
    server.json('GET', '/api/admin/actions', {'cards': []});
    await t.pump(const Duration(seconds: 21));
    await settle(t, 8);
    expect(find.byKey(const Key('today_empty')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الأشخاص: ثلاث شرائح للمالك، وبطاقة اليوم تفتح الشريحة', (t) async {
    await staffApp(t, role: 'owner');
    server.json('GET', '/api/admin/actions', {'cards': [{'key': 'workers', 'icon': 'engineering', 'title': 'فنيون ينتظرون التوثيق', 'count': 2, 'go': 'workers', 'sev': 'warn', 'tops': []}, {'key': 'identities_x', 'icon': 'badge', 'title': 'x', 'count': 1, 'go': 'people', 'sev': 'info', 'tops': []}]});
    await t.tap(nav('الطلبات'));
    await settle(t);
    await t.tap(nav('اليوم'));
    await settle(t, 8);
    await t.tap(find.byKey(const Key('act_identities_x')));
    await settle(t, 8);
    expect(find.byKey(const Key('seg_workers')), findsOneWidget);
    expect(find.byKey(const Key('seg_people')), findsOneWidget);
    expect(find.byKey(const Key('seg_customers')), findsOneWidget);
    expect(t.widget<ChoiceChip>(find.byKey(const Key('seg_people'))).selected, true);
    await closeApp(t);
    await staffApp(t, role: 'area');
    await t.tap(nav('الأشخاص'));
    await settle(t, 8);
    expect(find.byKey(const Key('seg_workers')), findsOneWidget);
    expect(find.byKey(const Key('seg_customers')), findsOneWidget);
    expect(find.byKey(const Key('seg_people')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الشارات على التبويبات: عدد التنبيهات والرسائل المنتظرة', (t) async {
    await staffApp(t);
    expect(find.descendant(of: find.byType(NavigationBar), matching: find.text('2')), findsOneWidget);
    expect(find.descendant(of: find.byType(NavigationBar), matching: find.text('3')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('التنبيهات: الحدّة والتفاصيل وأزرار الاتصال تفتح الأرقام الصحيحة', (t) async {
    await staffApp(t);
    await openAlerts(t);
    expect(text('طلب مكيفات بلا ترشيح منذ 35 دقيقة'), findsOneWidget);
    expect(text('نزاع جديد'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'اتصل بالعميل'), findsNWidgets(2));
    expect(find.widgetWithText(FilledButton, 'اتصل بالعامل'), findsOneWidget);
    await t.tap(find.widgetWithText(FilledButton, 'اتصل بالعامل'));
    await settle(t);
    expect(launched.single, startsWith('https://wa.me/966555000111'));
    await closeApp(t);
  });

  testWidgets('التنبيهات: التأجيل يرسل المفتاح، وحلّ النزاع يرسل الملاحظة', (t) async {
    await staffApp(t);
    await openAlerts(t);
    server.json('POST', '/api/admin/alerts/snooze', {'ok': true});
    await t.tap(find.widgetWithText(OutlinedButton, 'تأجيل 30د').first);
    await settle(t);
    final s = server.where('POST', '/api/admin/alerts/snooze').single.$3;
    expect(s['key'], 'stuck:q1');
    expect(s['minutes'], 30);
    await closeApp(t);
    await staffApp(t, alerts: [{'key': 'dispute:d1', 'sev': 'critical', 'title': 'نزاع جديد', 'detail': 'كسر', 'kind': 'dispute', 'requestId': 'q2', 'fix': {'label': 'احسم النزاع', 'op': 'resolve'}}]);
    await openAlerts(t);
    server.json('POST', '/api/admin/requests/q2/resolve', {'ok': true});
    await t.tap(find.byKey(const Key('alert_fix_dispute:d1')));
    await settle(t);
    await t.enterText(find.byType(TextField).last, 'عُوّض العميل');
    await t.tap(find.widgetWithText(FilledButton, 'حُلّ'));
    await settle(t);
    expect(server.where('POST', '/api/admin/requests/q2/resolve').single.$3['note'], 'عُوّض العميل');
    await closeApp(t);
  });

  testWidgets('التنبيهات: لا تنبيهات = رسالة اطمئنان', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/alerts', {'items': []});
    await openAlerts(t);
    expect(text('كل شيء يسير بشكل جيد'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('واتساب: الضغط يفتح رابط wa.me المعبّأ ثم يُعلَّم المحل مُرسَلاً', (t) async {
    await staffApp(t);
    await goTab(t, 'واتساب');
    await settle(t);
    expect(text('طلب مكيفات'), findsOneWidget);
    expect(text('بقي 2 من 2'), findsOneWidget);
    server.json('POST', '/api/admin/outbox/o1/mark', {'ok': true});
    await t.tap(find.widgetWithText(FilledButton, 'واتساب').first);
    await settle(t);
    await yesSent(t);
    expect(launched.single, startsWith('https://wa.me/966500000011'));   // مباشرة إلى واتساب بالرسالة جاهزة
    expect(server.where('POST', '/api/admin/outbox/o1/mark').length, 1);
    expect(find.byIcon(Icons.check_circle), findsOneWidget);
    expect(text('بقي 1 من 2'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('واتساب: إن لم يُفتح التطبيق لا يُعلَّم مُرسَلاً وتظهر رسالة', (t) async {
    await staffApp(t, launcherWorks: false);
    await goTab(t, 'واتساب');
    await settle(t);
    await t.tap(find.widgetWithText(FilledButton, 'واتساب').first);
    await settle(t);
    expect(text('تعذّر فتح واتساب'), findsOneWidget);
    expect(server.where('POST', '/api/admin/outbox/o1/mark'), isEmpty);
    expect(find.text('نسخ الرسالة'), findsNothing);
    expect(find.byIcon(Icons.check_circle), findsNothing);
    await closeApp(t);
  });

  testWidgets('واتساب: «علّمها كلها مُرسلة» ترسل mark-request بالطلب', (t) async {
    await staffApp(t);
    await goTab(t, 'واتساب');
    await settle(t);
    server.json('POST', '/api/admin/outbox/mark-request', {'marked': 2});
    await t.tap(text('علّمها كلها مُرسلة'));
    await settle(t);
    expect(server.where('POST', '/api/admin/outbox/mark-request').single.$3['requestId'], 'q1');
    await closeApp(t);
  });

  testWidgets('واتساب: لا رسائل = رسالة صريحة', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/dispatch-queue', {'pending': 0, 'items': []});
    await goTab(t, 'واتساب');
    await settle(t);
    expect(text('لا رسائل بانتظارك'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('المحادثات: قائمة بأدوارها وعلامة التدخل، وفتح المحادثة والرد وإعادتها للوكيل', (t) async {
    await staffApp(t);
    await goTab(t, 'المحادثات');
    await settle(t);
    expect(text('محل النور'), findsOneWidget);
    expect(find.byIcon(Icons.priority_high), findsOneWidget);
    await t.tap(text('محل النور'));
    await settle(t);
    expect(text('يحتاج تدخلاً: سؤال عن الأرباح'), findsOneWidget);
    expect(text('كم النسبة؟'), findsWidgets);
    server.json('POST', '/api/admin/convos/966500000011/reply', {'ok': true});
    await t.enterText(find.byType(TextField).last, 'التسجيل مجاني حالياً');
    await t.tap(find.byIcon(Icons.send));
    await settle(t);
    expect(server.where('POST', '/api/admin/convos/966500000011/reply').single.$3['text'], 'التسجيل مجاني حالياً');
    server.json('POST', '/api/admin/convos/966500000011/resolve', {'ok': true});
    await t.tap(text('أعِده للوكيل'));
    await settle(t);
    expect(server.where('POST', '/api/admin/convos/966500000011/resolve').length, 1);
    await closeApp(t);
  });

  testWidgets('الطلبات: فلتر المغلقة، ومفتاح طلبات الاختبار للمالك فقط ويعيد التحميل بـtests=1', (t) async {
    await staffApp(t, role: 'owner');
    await t.tap(nav('الطلبات'));
    await settle(t);
    await t.tap(find.byKey(const Key('rf_closed')));
    await settle(t);
    expect(text('منتهٍ'), findsOneWidget);
    expect(text('يبحث'), findsNothing);
    server.on('GET', '/api/admin/requests', (r) => r.url.queryParameters['tests'] != '1' ? (200, {'items': []}) : (200, {'items': [
      {'id': 'qt', 'craft': 'plumbing', 'status': 'working', 'test': true, 'createdAt': DateTime.now().millisecondsSinceEpoch - 60000, 'desc': 'تجربة', 'customerPhone': '966500009911', 'disputes': [], 'worker': {'name': 'فني المراجعة'}, 'price': 140},
    ]}));
    await t.tap(find.byKey(const Key('rf_all')));
    await t.ensureVisible(find.byKey(const Key('rf_tests')));
    await t.tap(find.byKey(const Key('rf_tests')));
    await settle(t);
    expect(find.widgetWithText(Chip, 'اختبار'), findsOneWidget);
    expect(text('يعمل'), findsOneWidget);
    expect(text('الفني: فني المراجعة · 140 ريال'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الطلبات: «جنّد» يظهر للطلب غير المسنَد فقط، لا للمُسنَد ولا للاختبار', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/requests', {'items': [
      {'id': 'a1', 'craft': 'ac', 'status': 'searching', 'createdAt': DateTime.now().millisecondsSinceEpoch - 60000, 'desc': 'x', 'customerPhone': '1', 'disputes': [], 'recruit': {'have': 0, 'min': 5}},
      {'id': 'a2', 'craft': 'ac', 'status': 'enroute', 'createdAt': DateTime.now().millisecondsSinceEpoch - 60000, 'desc': 'y', 'customerPhone': '2', 'disputes': [], 'recruit': {'have': 0, 'min': 5}},
      {'id': 'a3', 'craft': 'ac', 'status': 'searching', 'test': true, 'createdAt': DateTime.now().millisecondsSinceEpoch - 60000, 'desc': 'z', 'customerPhone': '3', 'disputes': [], 'recruit': {'have': 0, 'min': 5}},
    ]});
    await t.tap(nav('الطلبات'));
    await settle(t);
    await t.pump(const Duration(seconds: 13));
    await settle(t);
    expect(find.byKey(const Key('recruit_a1')), findsOneWidget);
    expect(find.byKey(const Key('recruit_a2')), findsNothing);
    expect(find.byKey(const Key('recruit_a3')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الطلبات: غير المالك لا يرى مفتاح طلبات الاختبار', (t) async {
    await staffApp(t, role: 'ops');
    await t.tap(nav('الطلبات'));
    await settle(t);
    expect(find.byKey(const Key('rf_tests')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الطلبات: الحالة بالعربية والنزاع المفتوح ظاهر وزر الاتصال بالعميل', (t) async {
    await staffApp(t);
    await t.tap(nav('الطلبات'));
    await settle(t);
    expect(text('يبحث'), findsOneWidget);
    expect(text('منتهٍ'), findsNothing);                          // الافتراضي «جارية الآن»: المنتهي مخفي
    expect(text('جارية (1)'), findsOneWidget);
    await t.tap(find.byKey(const Key('rf_all')));
    await settle(t);
    expect(text('منتهٍ'), findsOneWidget);
    expect(text('نزاع: كسر القطعة'), findsOneWidget);
    await t.tap(find.widgetWithText(OutlinedButton, 'العميل').first);
    await settle(t);
    expect(launched.single, startsWith('https://wa.me/966507000001'));
    await closeApp(t);
  });

  testWidgets('الفنيون: غير الموثّق أولاً، التوثيق والإيقاف يرسلان الإجراء الصحيح', (t) async {
    await staffApp(t);
    await goPeople(t, 'workers');
    await settle(t);
    final names = t.widgetList<Text>(find.byType(Text)).map((w) => w.data).whereType<String>().toList();
    expect(names.indexOf('عادل') < names.indexOf('وليد'), true);
    server.json('POST', '/api/admin/workers/w2/verify', {'ok': true});
    await t.tap(find.byKey(const Key('approve_w2')));
    await settle(t);
    await t.tap(find.byKey(const Key('signup_confirm')));
    await settle(t);
    expect(server.where('POST', '/api/admin/workers/w2/verify').length, 1);
    server.json('POST', '/api/admin/workers/w1/suspend', {'ok': true});
    await openMore(t, 'w1');
    await t.ensureVisible(find.byKey(const Key('suspend_w1')));
    await t.tap(find.byKey(const Key('suspend_w1')));
    await settle(t);
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await settle(t);
    expect(server.where('POST', '/api/admin/workers/w1/suspend').length, 1);
    await closeApp(t);
  });

  testWidgets('رفض الصلاحية من الخادم (403) يظهر برسالته ولا ينهار', (t) async {
    await staffApp(t);
    await goPeople(t, 'workers');
    await settle(t);
    server.json('POST', '/api/admin/workers/w2/verify', {'error': 'صلاحيتك لا تسمح بهذا الإجراء'}, status: 403);
    await t.tap(find.byKey(const Key('approve_w2')));
    await settle(t);
    await t.tap(find.byKey(const Key('signup_confirm')));
    await settle(t);
    expect(text('صلاحيتك لا تسمح بهذا الإجراء'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('القائمة: لا «اللوحة الكاملة» داخل التطبيق، و«وضع العميل» يعيد للخريطة', (t) async {
    await staffApp(t, role: 'owner');
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await t.drag(find.byType(ListView).first, const Offset(0, -900));
    await settle(t, 2);
    expect(text('اللوحة الكاملة'), findsNothing);
    await closeApp(t);
    await staffApp(t, role: 'ops');
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    expect(text('اللوحة الكاملة'), findsNothing);
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    await t.drag(find.byType(ListView).first, const Offset(0, -900));
    await settle(t, 2);
    await t.tap(text('حسابي').first);
    await settle(t);
    expect(find.byKey(const Key('role_tile_customer')), findsNothing);   // الموظف لا يبدّل دوره من حسابي
    await closeApp(t);
  });

  testWidgets('غرفة التوسع بتبويبين، وتبويب «فنيون للتجنيد» يعرض الأفراد', (t) async {
    await staffApp(t, role: 'owner');
    server.json('GET', '/api/admin/expansion', {'items': [], 'total': 0, 'hours': 72});
    server.json('GET', '/api/admin/expansion/individuals', {'items': [{'shopId': 's1', 'name': 'سباك رابغ', 'phone': '966500000001', 'craft': 'plumbing', 'craftName': 'سباكة', 'fit': 8, 'why': 'سباك فرد', 'mapUrl': null}], 'total': 1});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'غرفة التوسع');
    await settle(t, 4);
    await t.tap(find.byKey(const Key('exp_individuals')));
    await settle(t, 4);
    expect(text('سباك رابغ'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('العملاء والرسائل: زر «طلبها» يفتح طلب العميل من بطاقته', (t) async {
    await staffApp(t, role: 'owner');
    server.json('GET', '/api/admin/customers', {'total': 1, 'districts': [{'id': 'd1', 'name': 'الروضة', 'count': 1}], 'items': [
      {'userId': 'u3', 'name': 'أم سارة', 'phone': '966507000003', 'requests': 1, 'lastRequestId': 'q1', 'lastAt': 1, 'lastStatus': 'searching', 'craft': 'ac', 'districtId': 'd1', 'district': 'الروضة'},
    ]});
    server.json('GET', '/api/admin/requests/q1/detail', opsDetail());
    await goPeople(t, 'customers');
    await settle(t, 3);
    await t.tap(find.byKey(const Key('cust_req_u3')));
    await settle(t, 6);
    expect(text('المكيف لا يبرد'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الفنيون: «ينتظر محلاً» بزر «اربطه بمحل» يختار محلاً ويحفظ الربط', (t) async {
    await staffApp(t, role: 'owner');
    server.json('GET', '/api/admin/people/worker', {'role': 'worker', 'reasons': [], 'items': [
      {'id': 'w9', 'workerId': 'w9', 'name': 'حسن', 'phone': '966555000999', 'state': 'signup', 'origin': 'signup', 'inviteId': null, 'wa': null, 'verified': false, 'noShop': true, 'jobs': 0, 'rating': null},
    ]});
    server.json('GET', '/api/admin/workers/w9/shops', {'items': [{'partnerId': 'p7', 'name': 'محل النور', 'area': 'السلامة', 'km': 1.2, 'serves': true}, {'partnerId': 'p8', 'name': 'محل أبعد', 'area': '', 'km': 9.0, 'serves': false}]});
    server.json('POST', '/api/admin/workers/w9/sponsor', {'ok': true});
    await goPeople(t, 'workers');
    await settle(t, 3);
    expect(find.textContaining('ولا محل له'), findsOneWidget);
    await t.tap(find.byKey(const Key('link_shop_w9')));
    await settle(t, 4);
    expect(find.text('الأقرب'), findsOneWidget);     // التطبيق يقترح الأقرب أولاً
    await t.tap(find.byKey(const Key('link_to_p7')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/workers/w9/sponsor').single.$3, {'partnerId': 'p7', 'suggest': true});
    expect(find.byKey(const Key('sent_ok')), findsOneWidget);   // رسالة: أُرسل، ومن عليه الإجراء
    await t.tap(find.byKey(const Key('sent_ok')));
    await settle(t, 3);
    await closeApp(t);
  });

  testWidgets('تبويب الطلبات: زر «جنّد» يظهر لطلب متاحوه أقل من الحد فقط ويفتح غرفة التوسع', (t) async {
    await staffApp(t, role: 'ops');
    server.json('GET', '/api/admin/expansion', {'items': [], 'total': 0, 'hours': 72});
    server.json('GET', '/api/admin/expansion/individuals', {'items': [], 'total': 0});
    await t.tap(text('الطلبات'));
    await settle(t, 3);
    expect(find.byKey(const Key('recruit_q1')), findsOneWidget);
    expect(text('جنّد فنياً لحيّه'), findsOneWidget);
    expect(find.byKey(const Key('need_q1')), findsOneWidget);
    expect(text('ينقص فني متصل: عندك 1 من 5'), findsOneWidget);
    expect(find.byKey(const Key('recruit_q2')), findsNothing);
    await t.tap(find.byKey(const Key('recruit_q1')));
    await settle(t, 3);
    expect(text('غرفة التوسع'), findsWidgets);
    await closeApp(t);
  });
}

Map<String, dynamic> opsDetail({String status = 'searching', List? shops}) => {
      'id': 'q1', 'craft': 'ac', 'status': status, 'desc': 'المكيف لا يبرد', 'lat': 21.54, 'lng': 39.17, 'createdAt': DateTime.now().millisecondsSinceEpoch - 300000,
      'customerPhone': '966507000001', 'round': 1, 'maxRounds': 2, 'events': [{'text': 'أُرسل الطلب إلى المحل محل النور'}], 'services': [{'id': 'ac_check', 'icon': '🔍', 'name': 'فحص', 'price': 50}],
      'shops': shops ?? [
        {'refId': 'f1', 'outboxId': 'o1', 'shop': 'محل النور', 'phone': '966500000011', 'km': 0.4, 'status': 'sent', 'sent': false, 'text': 'نص الرسالة الأولى', 'wa': 'https://wa.me/966500000011?text=x', 'app': 'whatsapp://send?phone=966500000011&text=x', 'nominated': null},
        {'refId': 'f2', 'outboxId': 'o2', 'shop': 'مؤسسة الأمل', 'phone': '966500000012', 'km': 0.7, 'status': 'declined', 'sent': true, 'text': 'x', 'wa': 'https://wa.me/966500000012?text=y', 'nominated': null},
      ],
    };

void opsRoomTests() {
  testWidgets('غرفة العمليات: من الإرسال اليدوي تُفتح تفاصيل الطلب بمحلاته وحالة كل محل', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/requests/q1/detail', opsDetail());
    await goTab(t, 'واتساب');
    await settle(t, 3);
    await t.tap(find.byKey(const Key('ops_open_q1')));
    await settle(t, 6);
    expect(text('المحلات (2)'), findsOneWidget);
    expect(text('محل النور · 0.4 كم'), findsOneWidget);
    expect(text('لم تُرسل رسالتك'), findsOneWidget);                  // المحل الأول لم يُراسَل بعد
    expect(text('اعتذر'), findsWidgets);                              // الثاني اعتذر
    expect(text('المكيف لا يبرد'), findsOneWidget);
    expect(text('فحص'), findsOneWidget);                              // خدمة الطلب
    expect(find.byKey(const Key('ops_stage')), findsOneWidget);       // شريط المراحل: مشرف، محل، فني، وصل
    expect(text('فني متصل'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('غرفة العمليات: واتساب يفتح الرابط ثم يعلّم الرسالة مُرسلة، وفشل الفتح لا يعلّمها', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/requests/q1/detail', opsDetail());
    server.json('POST', '/api/admin/outbox/o1/mark', {'ok': true});
    await goTab(t, 'واتساب');
    await settle(t, 3);
    await t.tap(find.byKey(const Key('ops_open_q1')));
    await settle(t, 6);
    await t.tap(find.byKey(const Key('ops_wa_f1')));
    await settle(t, 4);
    await yesSent(t);
    expect(launched.single, startsWith('whatsapp://send?phone=966500000011'));   // مباشرة إلى واتساب بالرسالة جاهزة
    expect(server.where('POST', '/api/admin/outbox/o1/mark').length, 1);
    await closeApp(t);
    await staffApp(t, launcherWorks: false);
    server.json('GET', '/api/admin/requests/q1/detail', opsDetail());
    await goTab(t, 'واتساب');
    await settle(t, 3);
    await t.tap(find.byKey(const Key('ops_open_q1')));
    await settle(t, 6);
    await t.tap(find.byKey(const Key('ops_wa_f1')));
    await settle(t, 4);
    expect(text('تعذّر فتح واتساب'), findsOneWidget);
    expect(server.where('POST', '/api/admin/outbox/o1/mark'), isEmpty);
    await closeApp(t);
  });

  testWidgets('غرفة العمليات: «سجّل ردّ المحل» يرسل اسم العامل وجواله ومدة الوصول المختارة', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/requests/q1/detail', opsDetail());
    server.json('POST', '/api/admin/referrals/f1/nominate', {'ok': true});
    await goTab(t, 'واتساب');
    await settle(t, 3);
    await t.tap(find.byKey(const Key('ops_open_q1')));
    await settle(t, 6);
    await t.tap(find.byKey(const Key('ops_reply_f1')));
    await settle(t, 3);
    await t.enterText(find.byType(TextField).at(0), 'سالم');
    await t.enterText(find.byType(TextField).at(1), '0555123456');
    await t.tap(find.text('45 د'));
    await t.tap(find.byKey(const Key('ops_save_reply')));
    await settle(t, 6);
    final b = server.where('POST', '/api/admin/referrals/f1/nominate').single.$3;
    expect(b, {'name': 'سالم', 'phone': '0555123456', 'eta': 45});
    expect(text('سُجّل الرد وأُبلغ العميل'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('غرفة العمليات: اعتذار المحل، وتوسيع البحث، وإغلاق الطلب بعد تأكيد', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/requests/q1/detail', opsDetail());
    server.json('POST', '/api/admin/referrals/f1/decline', {'ok': true});
    server.json('POST', '/api/admin/requests/q1/expand', {'added': 3});
    server.json('POST', '/api/admin/requests/q1/close', {'ok': true});
    await goTab(t, 'واتساب');
    await settle(t, 3);
    await t.tap(find.byKey(const Key('ops_open_q1')));
    await settle(t, 6);
    await t.tap(find.widgetWithText(TextButton, 'اعتذر').first);
    await settle(t, 3);
    expect(server.where('POST', '/api/admin/referrals/f1/decline').length, 1);
    await t.tap(find.byKey(const Key('ops_expand')));
    await settle(t, 3);
    expect(server.where('POST', '/api/admin/requests/q1/expand').single.$3, {'n': 10});
    await t.ensureVisible(find.byKey(const Key('ops_close')));
    await t.tap(find.byKey(const Key('ops_close')));
    await settle(t, 3);
    expect(server.where('POST', '/api/admin/requests/q1/close'), isEmpty);       // لا إغلاق قبل التأكيد
    await t.tap(find.widgetWithText(FilledButton, 'نعم'));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/requests/q1/close').length, 1);
    await closeApp(t);
  });

  testWidgets('غرفة العمليات: بعد الإغلاق لا أزرار توسيع ولا ردّ، ويظهر عامل المحل المُرشَّح', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/requests/q1/detail', opsDetail(status: 'assigned', shops: [
      {'refId': 'f1', 'outboxId': 'o1', 'shop': 'محل النور', 'phone': '966500000011', 'km': 0.4, 'status': 'nominated', 'sent': true, 'text': 'x', 'wa': 'https://wa.me/1', 'nominated': {'name': 'سالم', 'phone': '966555123456', 'eta': 25}},
    ]));
    await goTab(t, 'واتساب');
    await settle(t, 3);
    await t.tap(find.byKey(const Key('ops_open_q1')));
    await settle(t, 6);
    expect(find.byKey(const Key('ops_expand')), findsNothing);
    expect(find.byKey(const Key('ops_reply_f1')), findsNothing);
    expect(text('العامل: سالم · +966555123456 · يصل خلال 25 د'), findsOneWidget);
    await closeApp(t);
  });
}

void metricsTests() {
  testWidgets('مقاييس التجربة: من قائمة الموظف تظهر الطلبات من 10، والبوابات الثلاث بقيمها', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/metrics', {'total': 4, 'target': 10, 'done': 2, 'cancelled': 1, 'open': 1, 'medianFirstResponseMin': 12.5, 'medianAcceptMin': 20, 'shopsContacted': 30, 'shopsAnswered': 6, 'shopsNominated': 4, 'avgBill': 210, 'ready': false,
      'gates': [{'name': 'أول استجابة خلال 30 دقيقة', 'target': '70% من الطلبات', 'value': 75, 'pass': true}, {'name': 'ردّ المحلات (ترشيح أو اعتذار)', 'target': '15% على الأقل', 'value': 20, 'pass': true}, {'name': 'طلبات اكتملت', 'target': '50% على الأقل', 'value': 50, 'pass': true}]});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'مقاييس التجربة');
    await settle(t, 6);
    expect(text('4 من 10 طلباً حقيقياً'), findsOneWidget);
    expect(text('لا ميزات جديدة قبل ذلك'), findsOneWidget);
    expect(find.byIcon(Icons.check_circle), findsNWidgets(3));
    expect(text('75%'), findsOneWidget);
    expect(text('12.5'), findsOneWidget);
    await closeApp(t);
  });
}

void shopsTests() {
  Future<void> openShops(WidgetTester t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/shops', {'total': 3, 'items': [
      {'id': 's1', 'name': 'محل النور للتكييف', 'phone': '966500000011', 'craft': 'ac', 'status': 'contacted', 'sent': 3, 'responses': 1, 'partner': false, 'invite': {'district': 'الحمراء', 'app': 'whatsapp://send?phone=966500000011&text=invite'}},
      {'id': 's2', 'name': 'مؤسسة الأمل', 'phone': '966500000012', 'craft': 'ac', 'status': 'registered', 'sent': 5, 'responses': 4, 'partner': true},
      {'id': 's3', 'name': 'محل بلا جوال', 'phone': null, 'craft': 'ac', 'status': 'unreached', 'sent': 0, 'responses': 0, 'partner': false},
    ]});
    server.json('GET', '/api/admin/partners', {'items': [{'id': 'p1', 'shopId': 's2', 'name': 'مؤسسة الأمل', 'workers': 2, 'app': 'whatsapp://send?phone=966500000012&text=x', 'panel': 'https://moallem.wardyat.net/p/abc'}]});
    await openMapShops(t);
  }

  testWidgets('المحلات والشركاء: القائمة بحالة كل محل، والبحث والتصفية، ومحل بلا جوال لا يُعتمد', (t) async {
    await openShops(t);
    expect(text('محل النور للتكييف'), findsOneWidget);
    expect(text('معتمد · 2 عامل'), findsOneWidget);
    expect(text('لا جوال لهذا المحل'), findsOneWidget);
    await t.tap(find.text('المعتمدة'));
    await settle(t, 2);
    expect(text('محل النور للتكييف'), findsNothing);
    expect(text('مؤسسة الأمل'), findsOneWidget);
    await t.tap(find.text('الكل'));
    await t.enterText(find.byType(TextField), 'النور');
    await settle(t, 2);
    expect(text('مؤسسة الأمل'), findsNothing);
    await closeApp(t);
  });

  testWidgets('اعتماد محل: تأكيد ثم ينشئ شريكاً ويفتح واتساب مباشرة بلوحته', (t) async {
    await openShops(t);
    server.json('POST', '/api/admin/partners', {'id': 'p9', 'panel': 'https://moallem.wardyat.net/p/zzz', 'app': 'whatsapp://send?phone=966500000011&text=lawha'});
    await t.tap(find.byKey(const Key('shop_approve_s1')));
    await settle(t, 3);
    expect(server.where('POST', '/api/admin/partners'), isEmpty);              // لا اعتماد قبل التأكيد
    await t.tap(find.byKey(const Key('shop_confirm')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/partners').single.$3, {'name': 'محل النور للتكييف', 'phone': '966500000011', 'shopId': 's1'});
    expect(launched.single, startsWith('whatsapp://send?phone=966500000011'));
    await closeApp(t);
  });

  testWidgets('الشريك: «أرسل لوحته على واتساب» يفتح واتساب برابط المحل المحفوظ', (t) async {
    await openShops(t);
    await t.tap(find.byKey(const Key('shop_send_s2')));
    await settle(t, 4);
    expect(launched.single, 'whatsapp://send?phone=966500000012&text=x');
    await closeApp(t);
  });

  testWidgets('الشريك: «لوحته» تفتح صفحة المحل داخل التطبيق لا في المتصفح', (t) async {
    await openShops(t);
    server.json('GET', '/api/partner/abc/state', {'workers': [], 'money': {}, 'openRequests': []});
    server.json('GET', '/api/partner/abc/tickets', {'items': [], 'team': []});
    await t.tap(find.byKey(const Key('shop_panel_s2')));
    await settle(t, 6);
    expect(find.byKey(const Key('shop_home')), findsOneWidget);
    expect(server.where('GET', '/api/partner/abc/state'), isNotEmpty);
    expect(launched, isEmpty);
    await closeApp(t);
  });
}

void districtsTests() {
  Map<String, dynamic> ov(int filled) => {
        'crafts': [{'id': 'ac', 'name': 'مكيفات'}, {'id': 'electric', 'name': 'كهرباء'}],
        'totalSlots': 4, 'filledSlots': filled,
        'districts': [
          {'id': 'd1', 'name': 'الحمراء', 'lat': 21.53, 'lng': 39.15, 'approx': true, 'filled': filled, 'total': 2, 'slots': {'ac': filled > 0 ? {'shopId': 's1', 'shop': 'محل النور', 'phone': '9665'} : null, 'electric': null}},
          {'id': 'd2', 'name': 'الشاطئ', 'lat': 21.58, 'lng': 39.11, 'approx': true, 'filled': 0, 'total': 2, 'slots': {'ac': null, 'electric': null}},
        ],
      };

  Future<void> openDistricts(WidgetTester t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/districts', ov(0));
    server.json('GET', '/api/admin/shops', {'total': 2, 'items': [
      {'id': 's1', 'name': 'محل النور', 'phone': '9665', 'craft': 'ac', 'status': 'registered', 'sent': 0, 'responses': 0, 'partner': true},
      {'id': 's2', 'name': 'محل غير معتمد', 'phone': '9666', 'craft': 'ac', 'status': 'contacted', 'sent': 0, 'responses': 0, 'partner': false},
    ]});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await tapTool(t, 'الأحياء والمحلات المسؤولة');
    await settle(t, 6);
  }

  testWidgets('الأحياء: الملخص، ثم مرشحو الخانة بالأقرب، «أرسل الدعوة» تفتح واتساب، و«عيّنه» تعيّن وترسل كتاب التعيين', (t) async {
    await openDistricts(t);
    expect(text('0 من 4 خانة لها محل مسؤول'), findsOneWidget);
    expect(text('الحمراء'), findsOneWidget);
    server.json('GET', '/api/admin/districts/d1/candidates', {'items': [
      {'id': 's1', 'name': 'محل النور', 'phone': '9665', 'km': 0.8, 'partner': false, 'invite': {'app': 'whatsapp://send?phone=9665&text=invite'}},
      {'id': 's2', 'name': 'مؤسسة الأمل', 'phone': '9666', 'km': 1.9, 'partner': true, 'invite': {'app': 'whatsapp://send?phone=9666&text=x'}},
    ]});
    server.json('POST', '/api/admin/districts/d1/appoint', {'ok': true, 'panel': 'https://moallem.wardyat.net/p/zz', 'app': 'whatsapp://send?phone=9665&text=appoint', 'overview': ov(1)});
    await t.tap(find.byKey(const Key('slot_d1_ac')));
    await settle(t, 4);
    expect(text('محل النور'), findsOneWidget);
    expect(text('0.8 كم'), findsOneWidget);
    expect(text('1.9 كم · معتمد'), findsOneWidget);
    await t.tap(find.byKey(const Key('cand_invite_s1')));
    await settle(t, 3);
    await yesSent(t);
    expect(launched.single, 'whatsapp://send?phone=9665&text=invite');
    await t.tap(find.byKey(const Key('cand_appoint_s1')));
    await settle(t, 5);
    await yesSent(t);
    expect(server.where('POST', '/api/admin/districts/d1/appoint').single.$3, {'shopId': 's1'});
    expect(launched.last, 'whatsapp://send?phone=9665&text=appoint');          // كتاب التعيين ولوحته مباشرة
    expect(text('1 من 4 خانة لها محل مسؤول'), findsOneWidget);
    expect(text('مكيفات: محل النور'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الأحياء: حرفة بلا محلات قريبة تُنبَّه لتشغيل الاكتشاف', (t) async {
    await openDistricts(t);
    server.json('GET', '/api/admin/districts', ov(1));
    server.json('POST', '/api/admin/districts/d1/assign', ov(0));
    server.json('GET', '/api/admin/districts/d2/candidates', {'items': []});
    await t.tap(find.byKey(const Key('slot_d2_electric')));
    await settle(t, 3);
    expect(text('لا محلات لهذه الحرفة قرب الحي'), findsOneWidget);
    await t.tapAt(const Offset(10, 10));
    await settle(t, 3);
    await closeApp(t);
  });
}


void inviteTests() {
  testWidgets('المحلات: «أرسل الدعوة» يفتح واتساب برسالة المحل الجاهزة باسمه وحيّه، وتظهر الحي في بطاقته', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/shops', {'total': 1, 'items': [{'id': 's1', 'name': 'محل النور للتكييف', 'phone': '966500000011', 'craft': 'ac', 'status': 'unreached', 'sent': 0, 'responses': 0, 'partner': false, 'invite': {'district': 'الحمراء', 'app': 'whatsapp://send?phone=966500000011&text=invite'}}]});
    server.json('GET', '/api/admin/partners', {'items': []});
    await openMapShops(t);
    expect(text('حي الحمراء'), findsOneWidget);
    await t.tap(find.byKey(const Key('shop_invite_s1')));
    await settle(t, 4);
    expect(launched.single, 'whatsapp://send?phone=966500000011&text=invite');
    await closeApp(t);
  });

  testWidgets('الأحياء: «اكتشاف المحلات الناقصة» بتأكيد يرسل max=40 ويعرض النتيجة والاستهلاك', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/districts', {'crafts': [{'id': 'ac', 'name': 'مكيفات'}], 'totalSlots': 1, 'filledSlots': 0, 'districts': [{'id': 'd1', 'name': 'الحمراء', 'filled': 0, 'total': 1, 'slots': {'ac': null}}]});
    server.json('GET', '/api/admin/shops', {'total': 0, 'items': []});
    server.json('POST', '/api/admin/districts/discover', {'calls': 12, 'added': 85, 'withPhone': 60, 'skipped': {}, 'errors': 0, 'usage': 12, 'cap': 300});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await tapTool(t, 'الأحياء والمحلات المسؤولة');
    await settle(t, 6);
    await t.tap(find.byKey(const Key('discover')));
    await settle(t, 3);
    expect(server.where('POST', '/api/admin/districts/discover'), isEmpty);       // لا بحث قبل التأكيد
    await t.tap(find.byKey(const Key('discover_go')));
    await settle(t, 5);
    expect(server.where('POST', '/api/admin/districts/discover').single.$3, {'max': 40});
    expect(text('أُجري 12 بحثاً، أُضيف 85 محلاً (60 بجوال). الاستهلاك 12 من 300 هذا الشهر.'), findsOneWidget);
    await closeApp(t);
  });
}


void controlTests() {
  testWidgets('ضبط العمالة: رصيد الضمان والمشتبه بهم، وقبول بلاغ ضمان بتعويض يرسل outcome وamount', (t) async {
    await staffApp(t);
    var calls = 0;
    server.on('GET', '/api/admin/control', (_) { calls++; return (200, {
      'fund': {'in': 40, 'out': 0, 'balance': 40}, 'arrivalM': 250, 'warrantyDays': 7,
      'claims': [{'id': 'g1', 'requestId': 'q1', 'text': 'التسريب رجع', 'status': calls > 1 ? 'upheld' : 'open', 'paid': 30}],
      'suspects': [{'id': 'w1', 'name': 'سعيد', 'partner': 'محل النور', 'level': 'high', 'score': 5, 'reasons': ['معاينات مجانية 4 من 4']}],
    }); });
    server.json('POST', '/api/admin/claims/g1/resolve', {'ok': true});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'ضبط العمالة والضمان');
    await settle(t, 6);
    expect(text('رصيد الضمان: 40 ريال'), findsOneWidget);
    expect(find.byKey(const Key('suspect_w1')), findsOneWidget);
    expect(text('مرتفع'), findsOneWidget);
    await t.tap(find.byKey(const Key('claim_up_g1')));
    await settle(t, 3);
    await t.enterText(find.byKey(const Key('claim_amount')), '30');
    await t.tap(find.byKey(const Key('claim_confirm')));
    await settle(t, 5);
    expect(server.where('POST', '/api/admin/claims/g1/resolve').single.$3, {'outcome': 'upheld', 'amount': 30.0});
    expect(text('مقبول · تعويض 30 ريال'), findsOneWidget);
    await closeApp(t);
  });
}


void financeAdminTests() {
  testWidgets('المالية: الحوالات المعلّقة تُؤكَّد، والمدينون ظاهرون بمبالغهم', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/finance', {'orders': 3, 'collectedFromWorkers': 10, 'dueFromWorkers': 20, 'platformShare': 15, 'sponsorAccrued': 10, 'sponsorHeld': 0, 'sponsorPaid': 0,
      'debtors': [{'workerId': 'w1', 'name': 'سعيد', 'phone': '9665', 'due': 20, 'count': 2}],
      'pendingPayments': [{'id': 'y1', 'workerId': 'w1', 'worker': 'سعيد', 'amount': 10, 'ref': 'SARIE-889', 'status': 'pending'}]});
    server.json('GET', '/api/admin/commissions', {'items': [], 'total': 0});
    server.json('GET', '/api/admin/compensations', {'items': []});
    server.json('POST', '/api/admin/payments/y1/confirm', {'ok': true});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'المالية');
    await settle(t, 6);
    expect(text('سعيد · 10 ريال'), findsOneWidget);
    expect(text('المرجع: SARIE-889'), findsOneWidget);
    expect(text('20 ريال'), findsWidgets);
    await t.tap(find.byKey(const Key('pay_ok_y1')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/payments/y1/confirm').length, 1);
    await closeApp(t);
  });
}


void rolloutTests() {
  testWidgets('خطة الانتشار: شريط التغطية العام، المراحل بنسبها، الحرف، وحالة كل خانة بالحي', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/rollout', {
      'overall': 7, 'total': 4,
      'crafts': [{'id': 'ac', 'name': 'مكيفات', 'active': true, 'pct': 50, 'none': 1, 'shop': 0, 'team': 0, 'live': 1}, {'id': 'electric', 'name': 'كهرباء', 'active': false, 'pct': 0, 'none': 2, 'shop': 0, 'team': 0, 'live': 0}],
      'phases': [{'id': 1, 'title': 'تجربة حي واحد', 'goal': 'مشرف واحد', 'pct': 100, 'done': true}, {'id': 2, 'title': 'المكيفات في كل جدة', 'goal': 'كل الأحياء', 'pct': 50, 'done': false}],
      'districts': [{'id': 'd1', 'name': 'الحمراء', 'slots': {'ac': 'live', 'electric': 'none'}}, {'id': 'd2', 'name': 'الشاطئ', 'slots': {'ac': 'none', 'electric': 'none'}}],
    });
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'خطة الانتشار');
    await settle(t, 6);
    expect(text('تغطية جدة: 7%'), findsOneWidget);
    expect(find.byKey(const Key('phase_1')), findsOneWidget);
    expect(text('مكيفات  · مفتوحة للعملاء'), findsOneWidget);
    expect(text('مكيفات: يعمل'), findsOneWidget);
    expect(text('كهرباء: لا مشرف'), findsWidgets);
    await closeApp(t);
  });
}


void identityTests() {
  testWidgets('مراجعة الهويات: القائمة والرفض بسبب والاعتماد', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/identities', {'required': false, 'items': [{'id': 'w1', 'name': 'سعيد', 'phone': '9665', 'craft': 'ac', 'at': 1, 'partner': 'محل النور'}]});
    server.json('POST', '/api/admin/identities/w1/approve', {'ok': true});
    server.json('POST', '/api/admin/identities/w1/reject', {'ok': true});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'مراجعة الهويات');
    await settle(t, 6);
    expect(text('سعيد · مكيفات'), findsOneWidget);
    expect(find.byKey(const Key('id_required_note')), findsOneWidget);
    await t.tap(find.byKey(const Key('id_no_w1')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('id_reject_go')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/identities/w1/reject').single.$3, {'note': 'الصورة غير واضحة، أعد رفعها'});
    await t.tap(find.byKey(const Key('id_ok_w1')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/identities/w1/approve').length, 1);
    await closeApp(t);
  });
}


void expansionTests() {
  testWidgets('غرفة التوسع: مجموعات حي × حرفة، المرشحون بدرجاتهم وأسبابهم، الإرسال يسجّل المراسلة، والتعيين يطلب اسم المنطقة', (t) async {
    await staffApp(t);
    final cand = (String id, String name, int score, {Object? contacted}) => {'shopId': id, 'name': name, 'phone': '96650000000$score', 'score': score, 'km': 3.2, 'rating': 4.7, 'ratingCount': 210, 'reasons': ['تقييم 4.7 من 210 مراجعاً', 'تعليقات إيجابية'], 'contactedAt': contacted,
      'invite': {'text': 'السلام عليكم', 'app': 'whatsapp://send?phone=1', 'wa': 'https://wa.me/1'}};
    server.json('GET', '/api/admin/expansion', {'total': 2, 'hours': 72, 'items': [
      {'key': 'c21.4:39.8|plumbing', 'craft': 'plumbing', 'craftName': 'سباكة', 'area': null, 'count': 2, 'candidates': [cand('s1', 'مؤسسة النخبة', 88), cand('s2', 'سباكة الحرم', 61, contacted: DateTime.now().millisecondsSinceEpoch - 5 * 3600000)]},
    ]});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'غرفة التوسع');
    await settle(t, 6);
    expect(text('سباكة — منطقة جديدة'), findsOneWidget);
    expect(text('2 طلبات'), findsOneWidget);
    expect(text('الأنسب'), findsOneWidget);
    expect(text('88'), findsOneWidget);
    expect(text('راسلناه قبل 5 ساعة'), findsOneWidget);
    server.json('POST', '/api/admin/expansion/contact', {'ok': true});
    await t.tap(find.byKey(const Key('wa_s1')));
    await settle(t, 4);
    await yesSent(t);
    expect(server.where('POST', '/api/admin/expansion/contact').single.$3['shopId'], 's1');
    server.json('POST', '/api/admin/expansion/appoint', {'ok': true, 'released': 2, 'app': 'whatsapp://send?phone=1&text=x'});
    await t.tap(find.byKey(const Key('appoint_s1')));
    await settle(t);
    await t.enterText(find.byKey(const Key('area_name')), 'العزيزية');
    await t.tap(find.byKey(const Key('area_ok')));
    await settle(t, 5);
    await yesSent(t);
    final b = server.where('POST', '/api/admin/expansion/appoint').single.$3;
    expect(b['shopId'], 's1'); expect(b['areaName'], 'العزيزية'); expect(b['key'], 'c21.4:39.8|plumbing');
    await closeApp(t);
  });
}


void ticketsAdminTests() {
  testWidgets('البلاغات: المفتوحة بتفاصيلها، «ثبت وعوّض» يطلب المبلغ ويرسله، و«لم يثبت» يرسل القرار', (t) async {
    await staffApp(t);
    final tk = (String id, String cat, {String reporter = 'customer', Object? reopen}) => {'id': id, 'status': 'open_admin', 'reporter': reporter, 'category': 'quality', 'categoryName': cat, 'text': 'التسريب رجع', 'createdAt': DateTime.now().millisecondsSinceEpoch - 3 * 3600000,
      'workerName': 'وليد', 'partnerName': 'محل النخبة', 'price': 80, 'reopenText': reopen, 'log': [{'text': 'فتح العميل البلاغ'}, {'text': 'أرسل المشرف فنياً بديلاً'}], 'resolution': null};
    server.json('GET', '/api/admin/tickets', {'items': [tk('t1', 'العمل غير مكتمل أو عاد الخلل', reopen: 'ما انحلت'), tk('t2', 'العميل لم يدفع', reporter: 'worker')], 'fund': {'balance': 120}, 'cap': 200, 'slaHours': 4});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    server.json('GET', '/api/me/inbox', {'items': [], 'counts': {'unread': 0, 'turn': 0}});
    await tapTool(t, 'البلاغات');
    await settle(t, 4);
    expect(text('الشكاوى'), findsWidgets);   // «البلاغات» صارت قائمة الشكاوى، والجدول القديم من زر «كل البلاغات»
    await t.tap(find.byKey(const Key('complaints_all')));
    await settle(t, 6);
    expect(find.byKey(const Key('ticket_t1')), findsOneWidget);
    expect(text('من الفني'), findsOneWidget);
    expect(text('الصندوق 120 ريال'), findsOneWidget);
    expect(find.textContaining('ما انحلت'), findsOneWidget);
    server.json('POST', '/api/admin/tickets/t1/resolve', {'ok': true, 'paid': 60});
    await t.tap(find.byKey(const Key('upheld_t1')));
    await settle(t, 3);
    await t.enterText(find.byKey(const Key('ticket_amount')), '60');
    await t.tap(find.byKey(const Key('ticket_upheld_ok')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/tickets/t1/resolve').single.$3, {'outcome': 'upheld', 'amount': 60});
    server.json('POST', '/api/admin/tickets/t2/resolve', {'ok': true, 'paid': 0});
    await t.tap(find.byKey(const Key('reject_t2')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/tickets/t2/resolve').single.$3, {'outcome': 'rejected', 'amount': 0});
    await closeApp(t);
  });
}

void hubsAdminTests() {
  testWidgets('مراكز الخريطة: القائمة تظهر، والإضافة بلا موقع تُنبّه، والحذف يرسل الإجراء', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/hubs', {'items': [{'id': 'h1', 'name': 'مركز دهان رابغ', 'craft': 'paint', 'lat': 22.8, 'lng': 39.03, 'phone': null, 'status': 'unreached'}]});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'مراكز الخريطة');
    await settle(t, 6);
    expect(find.byKey(const Key('hub_h1')), findsOneWidget);
    await t.tap(find.byKey(const Key('hub_add')));
    await settle(t, 2);
    expect(text('اضغط على الخريطة لتحديد الموقع أولاً'), findsOneWidget);
    server.json('POST', '/api/admin/hubs/h1/delete', {'ok': true});
    await t.tap(find.byKey(const Key('hub_del_h1')));
    await settle(t, 3);
    expect(server.where('POST', '/api/admin/hubs/h1/delete').length, 1);
    await closeApp(t);
  });
}

void stubCandidateTests() {
  testWidgets('غرفة التوسع: المحل المؤرشف يظهر بدرجته، وزر «اجلب بياناته» يرسل الطلب بلا زر إرسال', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/expansion', {'total': 1, 'hours': 72, 'items': [
      {'key': 'd1|electric', 'craft': 'electric', 'craftName': 'كهرباء', 'area': 'الروضة', 'count': 1, 'candidates': [
        {'shopId': 'sx', 'name': 'محل مرشح (مؤرشف)', 'phone': null, 'score': 77, 'km': 0, 'rating': 0, 'ratingCount': 0, 'reasons': ['محل مرشح بياناته مؤرشفة'], 'contactedAt': null, 'stub': true, 'invite': null}]}]});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await tapTool(t, 'غرفة التوسع');
    await settle(t, 6);
    expect(find.byKey(const Key('wa_sx')), findsNothing);
    server.json('POST', '/api/admin/shops/sx/refresh', {'ok': true, 'name': 'محل'});
    await t.tap(find.byKey(const Key('refresh_sx')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/shops/sx/refresh').length, 1);
    await closeApp(t);
  });
}

void teamTests() {
  testWidgets('الفريق: المالك فقط يراه؛ يرقّي من القائمة بدور مشرف مناطق وأحيائه، يغيّر الدور، ويحذف', (t) async {
    await staffApp(t, role: 'ops');
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    expect(text('الفريق والأدوار'), findsNothing);
    await closeApp(t);

    await staffApp(t, role: 'owner');
    var members = [{'id': 'a1b2c3d4e5', 'name': 'منى', 'role': 'area', 'roleName': 'مشرف منطقة', 'email': 'mona@company.com', 'districts': ['d5'], 'districtNames': ['الحمراء']}];
    server.on('GET', '/api/admin/staff', (_) => (200, {'items': members}));
    server.json('GET', '/api/admin/owner-emails', {'items': ['boss@gmail.com']});
    server.json('GET', '/api/admin/districts', {'districts': [{'id': 'd1', 'name': 'الروضة'}, {'id': 'd5', 'name': 'الحمراء'}]});
    server.json('GET', '/api/admin/users-promotable', {'items': [{'id': 'u9', 'name': 'سعد', 'email': 'saad@company.com', 'phone': null}]});
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await reveal(t, text('الفريق والأدوار'));
    await tapTool(t, 'الفريق والأدوار');
    await settle(t, 6);
    expect(find.byKey(const Key('owner_boss@gmail.com')), findsOneWidget);
    expect(find.byKey(const Key('staff_a1b2c3d4e5')), findsOneWidget);
    expect(text('مشرف منطقة'), findsOneWidget);

    // ترقية مستخدم من القائمة: بلا دور «مشرف منطقة»
    server.on('POST', '/api/admin/staff', (_) { members = [...members, {'id': 'f6f7f8f9f0', 'name': 'سعد', 'role': 'area', 'roleName': 'مشرف مناطق', 'email': 'saad@company.com', 'districts': ['d1'], 'districtNames': ['الروضة']}]; return (200, {'email': 'saad@company.com'}); });
    await t.tap(find.byKey(const Key('team_add')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('promo_u9')));
    await settle(t, 2);
    expect(find.byKey(const Key('role_area')), findsNothing);
    await t.ensureVisible(find.byKey(const Key('role_save')));
    await t.tap(find.byKey(const Key('role_save')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/staff').single.$3, {'name': 'سعد', 'email': 'saad@company.com', 'role': 'marketer'});
    expect(find.byKey(const Key('staff_f6f7f8f9f0')), findsOneWidget);
    expect(find.byKey(const Key('areas_f6f7f8f9f0')), findsOneWidget);
    expect(find.textContaining('الروضة'), findsWidgets);

    // تغيير الدور
    server.on('POST', '/api/admin/staff/a1b2c3d4e5/role', (_) { members[0] = {...members[0], 'role': 'finance', 'roleName': 'المالية'}; return (200, {'ok': true}); });
    await t.tap(find.byKey(const Key('role_btn_a1b2c3d4e5')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('role_finance')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('role_save')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/staff/a1b2c3d4e5/role').single.$3, {'role': 'finance'});
    expect(find.descendant(of: find.byKey(const Key('staff_a1b2c3d4e5')), matching: text('المالية')), findsOneWidget);

    // تعديل أحياء مشرف المناطق
    server.on('POST', '/api/admin/staff/f6f7f8f9f0/districts', (_) { members[1] = {...members[1], 'districts': ['d1', 'd5'], 'districtNames': ['الروضة', 'الحمراء']}; return (200, {'ok': true}); });
    await t.tap(find.byKey(const Key('role_btn_f6f7f8f9f0')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('dist_d5')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('role_save')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/staff/f6f7f8f9f0/districts').single.$3, {'districts': ['d1', 'd5']});

    // حذف بتأكيد
    server.on('POST', '/api/admin/staff/f6f7f8f9f0/delete', (_) { members.removeLast(); return (200, {'ok': true}); });
    await t.ensureVisible(find.byKey(const Key('del_btn_f6f7f8f9f0')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('del_btn_f6f7f8f9f0')));
    await settle(t, 3);
    // زر التأكيد يقع خارج نافذة الاختبار في هذا التخطيط، فنستدعيه مباشرة
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/staff/f6f7f8f9f0/delete').length, 1);
    expect(find.byKey(const Key('staff_f6f7f8f9f0')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الفريق: مشرف له محلات ومستحقات — يعرضها، وينقل محلاته إلى مشرف آخر، وسحب صلاحيته يحذّر منها', (t) async {
    await staffApp(t, role: 'owner');
    var members = [
      {'id': 'a1b2c3d4e5', 'name': 'منى', 'role': 'area', 'roleName': 'مشرف منطقة', 'email': 'mona@company.com', 'districts': ['d5'], 'districtNames': ['الحمراء'], 'shops': 3, 'due': 8},
      {'id': 'b2c3d4e5f6', 'name': 'سعد', 'role': 'area', 'roleName': 'مشرف منطقة', 'email': 'saad@company.com', 'districts': ['d1'], 'districtNames': ['الروضة'], 'shops': 0, 'due': 0},
    ];
    server.on('GET', '/api/admin/staff', (_) => (200, {'items': members}));
    server.json('GET', '/api/admin/owner-emails', {'items': ['boss@gmail.com']});
    server.json('GET', '/api/admin/districts', {'districts': [{'id': 'd1', 'name': 'الروضة'}, {'id': 'd5', 'name': 'الحمراء'}]});
    server.json('GET', '/api/admin/users-promotable', {'items': []});
    server.on('POST', '/api/admin/staff/a1b2c3d4e5/transfer', (_) { members[0] = {...members[0], 'shops': 0}; return (200, {'ok': true, 'shops': 3, 'invites': 0}); });
    server.on('POST', '/api/admin/staff/a1b2c3d4e5/delete', (_) => (200, {'ok': true}));
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await openTools(t);
    await reveal(t, text('الفريق والأدوار'));
    await tapTool(t, 'الفريق والأدوار');
    await settle(t, 6);
    expect(find.text('محلاته: 3 · مستحقاته: 8 ريال'), findsOneWidget);
    expect(find.byKey(const Key('transfer_btn_a1b2c3d4e5')), findsOneWidget);
    expect(find.byKey(const Key('transfer_btn_b2c3d4e5f6')), findsNothing, reason: 'بلا محلات لا نقل');
    await t.ensureVisible(find.byKey(const Key('transfer_btn_a1b2c3d4e5')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('transfer_btn_a1b2c3d4e5')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('transfer_to_b2c3d4e5f6')));
    await settle(t, 3);
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/staff/a1b2c3d4e5/transfer').single.$3, {'toId': 'b2c3d4e5f6'});
    // سحب صلاحية من له مستحقات: التحذير يذكرها
    await t.ensureVisible(find.byKey(const Key('del_btn_a1b2c3d4e5')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('del_btn_a1b2c3d4e5')));
    await settle(t, 3);
    expect(find.textContaining('له 8 ريال مستحقة'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('العملاء حسب المنطقة: تجميع بالأحياء وتصفية بحي، وتبويب العملاء لخدمة العملاء ومشرف المناطق', (t) async {
    for (final (role, labels) in [('area', ['اليوم', 'الطلبات', 'الأشخاص'])]) {
      await staffApp(t, role: role);
      for (final l in labels) { expect(nav(l), findsOneWidget, reason: '$role: $l'); }
      await goPeople(t, 'customers');
      await settle(t, 8);
      expect(find.byKey(const Key('customers_total')), findsOneWidget, reason: role);
      expect(find.byKey(const Key('cust_u1')), findsOneWidget, reason: role);
      expect(find.byKey(const Key('cust_d_d5')), findsOneWidget, reason: role);
      expect(find.byKey(const Key('cust_u3')), findsOneWidget, reason: role);
      await closeApp(t);
    }
  });
}

void moreByRoleTests() {
  testWidgets('المزيد: الأقسام مباشرة بلا طبقة زائدة وتختلف بحسب الدور', (t) async {
    for (final (role, owner) in [('owner', true), ('area', false)]) {
      await staffApp(t, role: role);
      await t.tap(find.byKey(const Key('nav_more')));
      await settle(t);
      expect(find.byKey(const Key('tools_entry')), findsNothing, reason: role);
      expect(text('وضع العميل'), findsNothing, reason: role);   // صار داخل «حسابي»
      if (owner) {
        // قائمة واحدة مسطّحة: كل أداة صف مباشر
        for (final k in ['livemap', 'numbers', 'control', 'money', 'approvals', 'tickets', 'journeys', 'hubs', 'team', 'system', 'other']) {
          expect(find.byKey(Key('tool_$k'), skipOffstage: false), findsOneWidget, reason: k);
        }
        expect(find.byKey(const Key('sec_المال'), skipOffstage: false), findsNothing);
      } else {
        expect(find.byKey(const Key('sec_المال'), skipOffstage: false), findsOneWidget, reason: role);
        expect(find.byKey(const Key('sec_الوارد'), skipOffstage: false), findsOneWidget, reason: role);
        for (final sec in ['بانتظار اعتمادك', 'المكان', 'النظام']) {
          expect(find.byKey(Key('sec_$sec'), skipOffstage: false), findsNothing, reason: '$role $sec');
        }
      }
      await closeApp(t);
    }
  });

  testWidgets('الأشخاص: لكل اسم زر خطوته؛ «أرسل المهام» يفتح واتساب ويحفظ، و«أرسل الدعوة» يعلّمها مرسلة', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/people/supervisor', {'role': 'supervisor', 'items': [
      {'id': 'a1', 'name': 'سعد', 'phone': '966555000001', 'state': 'linked', 'inviteId': null, 'wa': 'https://wa.me/966555000001?text=tasks'},
      {'id': 'v2', 'name': 'ريم', 'phone': '966555000002', 'state': 'new', 'inviteId': 'v2', 'wa': 'https://wa.me/966555000002?text=invite'},
    ]});
    server.json('POST', '/api/admin/people/supervisor/a1/tasked', {'ok': true});
    server.json('POST', '/api/admin/invites/v2/sent', {'ok': true});
    server.json('POST', '/api/admin/invites/v2/follow', {'ok': true});
    await goPeople(t, 'supervisors');
    expect(text('أرسل المهام'), findsOneWidget);
    await t.tap(find.byKey(const Key('next_a1')));
    await settle(t, 6);
    expect(launched.last, 'https://wa.me/966555000001?text=tasks');
    await yesSent(t);
    expect(server.where('POST', '/api/admin/people/supervisor/a1/tasked'), hasLength(1));
    await t.tap(find.byKey(const Key('next_v2')));
    await settle(t, 6);
    await yesSent(t);
    expect(server.where('POST', '/api/admin/invites/v2/sent'), hasLength(1));
    await closeApp(t);
  });

  testWidgets('الأشخاص: يفتح دائماً على «فريقي» (جيش الداعي) مهما كان آخر قسم', (t) async {
    await staffApp(t);
    await (await SharedPreferences.getInstance()).setString('people_seg', 'supervisors');
    await t.tap(nav('الأشخاص'));
    await settle(t, 8);
    expect(find.byKey(const Key('team_views')), findsOneWidget);
    expect(find.byKey(const Key('role_supervisor')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الأشخاص: اختيار قسم يُحفظ ليُفتح عليه المرة القادمة', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/people/supervisor', {'role': 'supervisor', 'reasons': [], 'items': []});
    await goPeople(t, 'supervisors');
    expect((await SharedPreferences.getInstance()).getString('people_seg'), 'supervisors');
    await closeApp(t);
  });

  testWidgets('مشرف المنطقة: «الأشخاص» فيها قسم «محل» وفيه زر «أضف محلاً» الظاهر', (t) async {
    await staffApp(t, role: 'area');
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': [], 'items': []});
    await goPeople(t, 'shops');
    expect(find.byKey(const Key('role_shop')), findsOneWidget);
    expect(find.byKey(const Key('add_shop')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الأشخاص: بطاقة المشرف المرتبط عليها كل شيء: الحذف مع حسابه ونقل محلاته تلقائياً', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/people/supervisor', {'role': 'supervisor', 'reasons': [], 'items': [
      {'id': 'a1', 'staffId': 'a1b2c3d4e5', 'name': 'سعد', 'phone': '966555000001', 'state': 'linked', 'inviteId': null, 'wa': 'https://wa.me/966555000001?text=tasks', 'shopsCount': 3, 'shopNames': ['أ', 'ب', 'ج'], 'due': 5, 'paid': 0, 'orders': 2, 'districtNames': ['الحمراء'], 'others': []},
    ]});
    server.json('POST', '/api/admin/staff/a1b2c3d4e5/remove', {'ok': true, 'movable': 3, 'left': 0, 'deleted': true});
    await goPeople(t, 'supervisors');
    await openMore(t, 'a1');
    await t.tap(find.byKey(const Key('rm_a1')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('sup_delete')));
    await t.tap(find.byKey(const Key('sup_delete')));
    await t.pumpAndSettle();
    expect(find.textContaining('محلاته (3) تنتقل تلقائياً'), findsOneWidget);
    expect(find.textContaining('مستحقاته (5 ريال)'), findsOneWidget);
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/staff/a1b2c3d4e5/remove').single.$3, {'deleteAccount': true, 'transferTo': 'auto'});
    await closeApp(t);
  });

  testWidgets('الأشخاص: بطاقة مشرف لم يرتبط عليها المرحلة والحذف مباشرة (بلا شاشة أخرى)', (t) async {
    await staffApp(t);
    server.json('GET', '/api/admin/people/supervisor', {'role': 'supervisor', 'reasons': ['لم يرد'], 'items': [
      {'id': 'v2', 'name': 'ريم', 'phone': '966555000002', 'state': 'sent', 'inviteId': 'v2', 'wa': 'https://wa.me/966555000002?text=invite', 'stage': 'sent', 'since': 1, 'reason': null, 'next': null, 'log': [], 'candidates': []},
    ]});
    server.json('POST', '/api/admin/invites/v2/delete', {'ok': true});
    await goPeople(t, 'supervisors');
    expect(find.byKey(const Key('bar_v2')), findsOneWidget);
    await openMore(t, 'v2');
    await t.tap(find.byKey(const Key('del_v2')));
    await t.pumpAndSettle();
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/invites/v2/delete'), hasLength(1));
    await closeApp(t);
  });
}

void restrictedButtonsTests() {
  testWidgets('كل تنبيه بزر حل واحد بارز، والبدائل تحت «خيارات أخرى»', (t) async {
    final data = [
      {'key': 'recruit:q1', 'sev': 'warn', 'title': 'طلب دهان بلا ترشيح', 'detail': 'جنّد', 'customerPhone': '966507000001', 'kind': 'recruit', 'requestId': 'q1', 'fix': {'label': 'جنّد فنياً لهذا الحي', 'op': 'open', 'screen': 'expansion'}},
      {'key': 'dispute:d1', 'sev': 'critical', 'title': 'نزاع جديد', 'detail': 'كسر القطعة', 'customerPhone': '966507000002', 'kind': 'dispute', 'requestId': 'q2', 'fix': {'label': 'احسم النزاع', 'op': 'resolve'}},
      {'key': 'late:q3', 'keys': ['late:q3', 'lost:q3'], 'sev': 'critical', 'title': 'تأخر سامي عن موعده', 'detail': 'الوعد 10', 'workerPhone': '966507000003', 'kind': 'late', 'requestId': 'q3', 'fix': {'label': 'حوّل الطلب لفني آخر', 'op': 'post', 'path': '/api/admin/requests/q3/reassign', 'confirm': 'سحب الطلب؟', 'done': 'حُوِّل'}},
    ];
    await staffApp(t, role: 'owner', alerts: data);
    await openAlerts(t);
    expect(find.byKey(const Key('alert_fix_recruit:q1')), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'احسم النزاع'), findsOneWidget);
    expect(find.byKey(const Key('alert_open_recruit:q1')), findsNothing, reason: 'البدائل مخفية');
    await t.tap(find.descendant(of: find.byKey(const Key('alert_more_recruit:q1')), matching: find.text('خيارات أخرى')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('alert_open_recruit:q1')), findsOneWidget);
    expect(text('اتصل بالعميل'), findsWidgets);
    await t.ensureVisible(find.byKey(const Key('alert_fix_late:q3')));
    await t.tap(find.byKey(const Key('alert_fix_late:q3')));
    await t.pumpAndSettle();
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/requests/q3/reassign'), hasLength(1));
    await closeApp(t);
  });
}

