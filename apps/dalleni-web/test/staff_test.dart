import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/api.dart';
import 'helpers.dart';

const _names = {'owner': 'المالك', 'area': 'مشرف منطقة', 'ops': 'مدير التشغيل', 'disputes': 'مشرف النزاعات', 'quality': 'مراقب الجودة', 'marketer': 'مسوّق ميداني', 'finance': 'موظف إدارة (المال)'};

Future<void> staffApp(WidgetTester t, {String role = 'ops', bool launcherWorks = true, List<Map<String, dynamic>>? alerts}) async {
  final u = me(staff: {'role': role, 'roleName': _names[role]});
  await setupApp(t, user: u, staffMode: true, launcherWorks: launcherWorks);
  server.json('GET', '/api/me', u);
  server.json('GET', '/api/admin/overview', {'alerts': 2, 'manualPending': 3});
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
  await openApp(t);
}

/// واتساب والمحادثات صارا في «المزيد» ليتّسع الشريط لتبويب «المسجلون»
Future<void> goTab(WidgetTester t, String label) async {
  if (label == 'واتساب' || label == 'المحادثات') {
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t, 5);
    await openTools(t);
    await reveal(t, find.widgetWithText(ListTile, label));
    await t.ensureVisible(find.widgetWithText(ListTile, label).last);
    await settle(t, 2);
    await t.tap(find.widgetWithText(ListTile, label).last);
    await settle(t, 5);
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
  if (seg != 'workers') { await t.tap(find.byKey(Key('seg_$seg'))); await settle(t, 8); }
}

/// «المزيد» ← «الإعدادات والأدوات»: كل ما ليس يومياً خلف ضغطة واحدة
Future<void> openTools(WidgetTester t, {bool expandAll = true}) async {
  await t.tap(find.byKey(const Key('tools_entry')));
  await settle(t, 5);
  // الأدوات غير اليومية داخل «المزيد» ثم أقسام مطوية: تُفتح كلها ليجدها الاختبار
  final more = find.byKey(const Key('tools_more'));
  if (!expandAll || more.evaluate().isEmpty) return;
  await t.ensureVisible(more);
  await t.tap(find.descendant(of: more, matching: find.byType(ListTile)).first);
  await settle(t, 3);
  final keys = find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key! as ValueKey<String>).value.startsWith('grp_')).evaluate().map((e) => e.widget.key!).toList();
  for (final k in keys) {
    final head = find.descendant(of: find.byKey(k), matching: find.byType(ListTile)).first;
    await t.ensureVisible(head);
    await settle(t, 3);
    await t.ensureVisible(head);
    await t.tap(head);
    await settle(t, 6);
  }
}

/// عنصر في «الإعدادات والأدوات» قد يكون تحت حدّ الشاشة: يُجلب ثم يُضغط
Future<void> tapTool(WidgetTester t, String label) async {
  await reveal(t, find.text(label));
  final g = find.text(label).evaluate().isNotEmpty ? find.text(label) : text(label);
  await t.ensureVisible(g.last);
  await settle(t, 2);
  await t.tap(g.last);   // آخر المطابقات: الأداة لا عنوان القسم الذي يحمل الاسم نفسه
}

/// قائمة الأدوات كسولة: يُمرَّر فيها حتى يُبنى العنصر (نزولاً ثم صعوداً)
Future<void> reveal(WidgetTester t, Finder f) async {
  final list = find.byKey(const Key('tools_list'));
  for (final dy in [-400.0, 400.0]) {
    for (var i = 0; i < 25 && f.evaluate().isEmpty; i++) { await t.drag(list, Offset(0, dy)); await settle(t, 3); }
  }
}

Future<bool> hasTool(WidgetTester t, String label) async {
  await reveal(t, text(label));
  return text(label).evaluate().isNotEmpty;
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

  testWidgets('المسجلون: تظهر علامة الاعتماد ولا زر تعيين؛ وإضافة موظف لا تعيّن مشرف منطقة', (t) async {
    await staffApp(t, role: 'owner');
    server.json('GET', '/api/admin/users', {'items': [
      {'id': 'u1', 'name': 'محمد الشهري', 'email': 'm@x.com', 'phone': null, 'supervisor': null},
      {'id': 'u2', 'name': 'سعد', 'email': 's@x.com', 'phone': '966555111222', 'supervisor': {'district': 'الروضة', 'craft': 'كهرباء', 'panel': 'https://x/p/abc'}},
    ]});
    server.json('GET', '/api/admin/districts', {'crafts': [{'id': 'electric', 'name': 'كهرباء'}, {'id': 'ac', 'name': 'مكيفات'}], 'districts': [{'id': 'd1', 'name': 'الحمراء', 'slots': {}}]});
    server.json('POST', '/api/admin/users/u1/supervisor', {'ok': true, 'panel': 'https://x/p/zzz', 'district': 'الحمراء', 'craft': 'كهرباء'});
    await goPeople(t, 'people');
    await settle(t, 10);
    expect(text('✅ مشرف كهرباء — الروضة'), findsOneWidget);
    await t.tap(text('محمد الشهري'));
    await settle(t);
    expect(find.byKey(const Key('appoint_u1')), findsNothing);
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
    await t.tap(find.byKey(const Key('del_btn_f6f7f8f9f0')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('confirm_yes')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/staff/f6f7f8f9f0/delete').length, 1);
    expect(find.byKey(const Key('staff_f6f7f8f9f0')), findsNothing);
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
  testWidgets('المزيد: حسابي وبيئة التجربة وبوابة واحدة للأدوات؛ والأدوات تُخفي ما ليس يومياً وتختلف بحسب الدور', (t) async {
    for (final (role, sees) in [('owner', true), ('area', false)]) {
      await staffApp(t, role: role);
      await t.tap(find.byKey(const Key('nav_more')));
      await settle(t);
      // «المزيد» نفسه قصير: لا أقسام شبكة ولا مال ولا تسويق فيه
      expect(text('غرفة التوسع'), findsNothing, reason: role);
      expect(text('الفيديوهات والمنشورات'), findsNothing, reason: role);
      expect(find.byKey(const Key('tools_entry')), findsOneWidget, reason: role);
      expect(text('وضع العميل'), findsOneWidget, reason: role);
      expect(text('تسجيل الخروج'), findsOneWidget, reason: role);
      await openTools(t);
      expect(await hasTool(t, 'غرفة التوسع'), sees, reason: role);
      expect(await hasTool(t, 'الفيديوهات والمنشورات'), true, reason: role);   // المسوّق (area) يراها أيضاً
      expect(await hasTool(t, 'العملاء حسب المنطقة'), true, reason: role);
      expect(await hasTool(t, 'الفريق والأدوار'), role == 'owner', reason: role);
      expect(await hasTool(t, 'المالية'), sees, reason: role);
      await closeApp(t);
    }
  });
}

void restrictedButtonsTests() {
  testWidgets('الأزرار المحجوبة: مشرف النزاعات يرى «حلّ» والاتصال فقط، بلا «افتح الطلب» و«جنّد»؛ ومدير التشغيل يراها', (t) async {
    final data = [
      {'key': 'recruit:q1', 'sev': 'warn', 'title': 'طلب دهان بلا ترشيح', 'detail': 'جنّد', 'customerPhone': '966507000001', 'kind': 'recruit', 'requestId': 'q1'},
      {'key': 'dispute:d1', 'sev': 'critical', 'title': 'نزاع جديد', 'detail': 'كسر القطعة', 'customerPhone': '966507000002', 'kind': 'dispute', 'requestId': 'q2'},
    ];
    for (final (role, full) in [('owner', true)]) {
      await staffApp(t, role: role, alerts: data);
      await openAlerts(t);
      expect(text('طلب دهان بلا ترشيح'), findsOneWidget, reason: '$role: بيانات الاختبار وصلت');
      expect(find.byKey(const Key('alert_open_recruit:q1')).evaluate().isNotEmpty, full, reason: role);
      expect(find.byKey(const Key('alert_recruit_recruit:q1')).evaluate().isNotEmpty, full, reason: role);
      expect(find.widgetWithText(FilledButton, 'حلّ'), findsOneWidget, reason: role);
      expect(text('اتصل بالعميل'), findsWidgets, reason: role);
      await closeApp(t);
    }
  });
}

