// رحلة المشرف الأولى: شاشة واحدة وخيار واحد حتى ثلاثة محلات، وتعود إلى الخطوة نفسها إن انقطعت
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/native.dart';
import 'helpers.dart';
import 'staff_test.dart' hide main;

Map<String, dynamic> jr({int sent = 0, List unsent = const [], bool done = false}) => {'goal': 3, 'added': sent + unsent.length, 'sent': sent, 'linked': 0, 'unsent': unsent, 'done': done};

void main() {
  testWidgets('رحلة المشرف: اختر من جهاتي ← تُفتح الدعوة ← يزيد العداد ← عند الثالث «ادخل إلى التطبيق»', (t) async {
    await staffApp(t, role: 'area', journey: jr());
    server.json('POST', '/api/admin/invites', {'added': [{'id': 's1', 'wa': 'https://wa.me/966555000111?text=x'}], 'failed': []});
    server.json('POST', '/api/admin/invites/s1/sent', {'ok': true});
    Native.pickContactFn = () async => {'name': 'محل النور', 'phone': '0555000111'};
    await settle(t, 6);
    expect(find.byKey(const Key('supervisor_journey')), findsOneWidget);
    expect(find.text('أضف أول محل في حيّك'), findsOneWidget);
    expect(find.text('0 من 3'), findsOneWidget);
    expect(nav('الأشخاص'), findsNothing);                      // بقية التطبيق مخفية: خيار واحد على الشاشة
    server.json('GET', '/api/admin/journey', jr(sent: 1));
    await t.tap(find.byKey(const Key('jr_add')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/invites').single.$3, {'type': 'shop', 'items': [{'name': 'محل النور', 'phone': '0555000111'}]});
    expect(launched.last, startsWith('https://wa.me/966555000111'));
    expect(server.where('POST', '/api/admin/invites/s1/sent'), hasLength(1));
    expect(find.text('1 من 3'), findsOneWidget);
    expect(find.text('أضف المحل 2 من 3'), findsOneWidget);
    server.json('GET', '/api/admin/journey', jr(sent: 3, done: true));
    await t.tap(find.byKey(const Key('jr_add')));
    await settle(t, 6);
    expect(find.byKey(const Key('jr_exit')), findsOneWidget);
    await t.tap(find.byKey(const Key('jr_exit')));
    await settle(t, 4);
    expect(find.byKey(const Key('supervisor_journey')), findsNothing);
    expect(nav('الأشخاص'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('رحلة المشرف: إن انقطع بعد إضافة محل بلا إرسال، يعود إلى «أرسل الدعوة» لا إلى البداية', (t) async {
    await staffApp(t, role: 'area', journey: jr(sent: 1, unsent: [{'id': 's9', 'name': 'محل الأمانة', 'phone': '966555000222', 'wa': 'https://wa.me/966555000222?text=x'}]));
    server.json('POST', '/api/admin/invites/s9/sent', {'ok': true});
    expect(find.text('أرسل دعوة محل الأمانة'), findsOneWidget);
    await t.tap(find.byKey(const Key('jr_send')));
    await settle(t, 6);
    expect(server.where('POST', '/api/admin/invites/s9/sent'), hasLength(1));
    await closeApp(t);
  });

  testWidgets('رحلة المشرف: «لاحقاً» يدخل التطبيق، وبطاقة «أكمل رحلتك» تعيده إليها', (t) async {
    await staffApp(t, role: 'area', journey: jr());
    await t.tap(find.byKey(const Key('jr_later')));
    await settle(t, 4);
    expect(find.byKey(const Key('supervisor_journey')), findsNothing);
    expect(nav('الأشخاص'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('اللوحة: بطاقة «أكمل رحلتك» قابلة للضغط وتفتح الرحلة من جديد، وتعمل بعد «لاحقاً»', (t) async {
    await staffApp(t, role: 'area', journey: jr(sent: 1));
    server.json('GET', '/api/admin/actions', {'cards': [
      {'key': 'journey', 'icon': 'flag', 'title': 'أكمل رحلتك: أضف محلاتك', 'count': 2, 'go': 'journey', 'sev': 'warn', 'tops': ['1 من 3 محلات أُرسلت دعوتها']},
    ]});
    await settle(t, 4);
    await t.tap(find.byKey(const Key('jr_later')));
    await settle(t, 6);
    expect(find.byKey(const Key('supervisor_journey')), findsNothing);
    expect(find.byKey(const Key('act_journey')), findsOneWidget);
    await t.tap(find.byKey(const Key('act_journey')));
    await settle(t, 8);
    expect(find.byKey(const Key('supervisor_journey')), findsOneWidget);
    expect(find.text('أضف المحل 2 من 3'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('اللوحة: بطاقة «أضف محلاً» تفتح شاشة إضافة المحل مباشرة', (t) async {
    await staffApp(t, role: 'area', journey: jr(sent: 3, done: true));
    server.json('GET', '/api/admin/actions', {'cards': [
      {'key': 'newshop', 'icon': 'storefront', 'title': 'أضف محلاً', 'count': 0, 'go': 'addshop', 'sev': 'info', 'tops': ['باسمه وجواله']},
    ]});
    server.json('GET', '/api/admin/invites', {'items': []});
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': [], 'items': []});
    await t.tap(nav('الأشخاص'));
    await settle(t, 6);
    await t.tap(nav('اليوم'));
    await settle(t, 8);
    expect(find.byKey(const Key('act_newshop')), findsOneWidget);
    await t.tap(find.byKey(const Key('act_newshop')));
    await settle(t, 8);
    expect(find.text('أضف محلات'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('رحلة المشرف: يقترح محلاً من خريطة حيّه بزر واحد «أرسل له الدعوة»، و«محل آخر مقترح» يبدّل المقترح', (t) async {
    await staffApp(t, role: 'area', journey: {...jr(), 'suggest': [
      {'shopId': 'sf1', 'name': 'مركز شموع للسباكة', 'craft': 'سباكة', 'district': 'dppm8zo', 'districtName': 'مدينة رابغ'},
      {'shopId': 'sf2', 'name': 'مؤسسة المتحدون', 'craft': 'كهرباء', 'district': 'dppm8zo', 'districtName': 'مدينة رابغ'},
    ]});
    server.json('POST', '/api/admin/areas/dppm8zo/invite', {'invite': {'id': 'n1', 'wa': 'https://wa.me/966532113864?text=x'}});
    server.json('POST', '/api/admin/invites/n1/sent', {'ok': true});
    await settle(t, 6);
    expect(find.textContaining('مركز شموع للسباكة'), findsOneWidget);
    await t.tap(find.byKey(const Key('jr_next_suggest')));
    await settle(t, 4);
    expect(find.textContaining('مؤسسة المتحدون'), findsOneWidget);
    server.json('GET', '/api/admin/journey', jr(sent: 1));
    await t.tap(find.byKey(const Key('jr_suggest')));
    await settle(t, 8);
    expect(server.where('POST', '/api/admin/areas/dppm8zo/invite').single.$3, {'shopId': 'sf2'});
    expect(launched.last, startsWith('https://wa.me/966532113864'));
    expect(server.where('POST', '/api/admin/invites/n1/sent'), hasLength(1));
    expect(find.text('1 من 3'), findsOneWidget);
    await closeApp(t);
  });
}
