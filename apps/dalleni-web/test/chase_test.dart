// شاشة الملاحقة الكاملة: تظهر فوق التطبيق بأزرار الخادم، وكل ضغطة ترسل رمز الملاحقة
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/chase_screen.dart';
import 'package:fanni/native.dart';
import 'helpers.dart';

Map<String, dynamic> item(String lvl, List<Map<String, dynamic>> btns, {Map<String, dynamic>? choices, bool loud = true}) => {
      'id': 'q1', 't': 'TOK', 'lvl': lvl, 'level': lvl, 'levelName': lvl, 'title': 'العميل ينتظرك', 'body': 'أم سارة ينتظرك منذ 16 دقيقة ولم تتحرك', 'loud': loud, 'btns': btns, 'choices': choices,
    };

void main() {
  testWidgets('الفني: تظهر الشاشة الكاملة، و«في الطريق» يرسل الرمز، ثم تُغلق حين تُحل', (t) async {
    await setupApp(t, user: me(role: 'customer'));
    var n = 0;
    server.on('GET', '/api/chase/mine', (_) => {'items': n == 0 ? [item('worker', [
      {'id': 'enroute', 'label': 'في الطريق', 'kind': 'post', 'color': 'green'},
      {'id': 'late15', 'label': 'سأتأخر 15 دقيقة', 'kind': 'post'},
      {'id': 'cant', 'label': 'لا أستطيع', 'kind': 'post', 'color': 'red', 'confirm': 'متأكد؟'},
    ])] : []});
    server.on('POST', '/api/chase/act', (_) { n++; return {'ok': true, 'msg': 'سجّلنا أنك في الطريق'}; });
    await openApp(t);
    ChaseWatcher.start();
    await settle(t);
    expect(find.byKey(const Key('chase_screen')), findsOneWidget);
    expect(text('أم سارة ينتظرك'), findsOneWidget);
    await t.tap(find.byKey(const Key('chase_btn_enroute')));
    await settle(t);
    final a = server.where('POST', '/api/chase/act').single.$3;
    expect(a['t'], 'TOK'); expect(a['a'], 'enroute');
    expect(find.byKey(const Key('chase_screen')), findsNothing, reason: 'حُلّت فأُغلقت');
    ChaseWatcher.stop();
    await closeApp(t);
  });

  testWidgets('المحل: «اختر فنياً آخر» يعرض فريقه، والاختيار يرسل الفني بعد التأكيد', (t) async {
    await setupApp(t, user: me(role: 'customer'));
    server.json('GET', '/api/chase/mine', {'items': [item('shop', [
      {'id': 'pick', 'label': 'أرسل فني 2', 'kind': 'post', 'arg': 'w2', 'color': 'green'},
      {'id': 'list', 'label': 'اختر فنياً آخر', 'kind': 'open'},
      {'id': 'call_worker', 'label': 'اتصل بالفني', 'kind': 'tel', 'phone': '966500000009'},
      {'id': 'none', 'label': 'ليس عندي فني', 'kind': 'post', 'color': 'red'},
    ], choices: {'kind': 'pick', 'title': 'فنيو محلك', 'items': [{'id': 'w2', 'name': 'فني 2', 'sub': 'متصل الآن'}, {'id': 'w5', 'name': 'فني 5', 'sub': 'غير متصل'}]})]});
    server.json('POST', '/api/chase/act', {'ok': true, 'msg': 'أُرسل'});
    await openApp(t);
    ChaseWatcher.start();
    await settle(t);
    await t.tap(find.byKey(const Key('chase_btn_call_worker')));
    await settle(t);
    expect(launched.last, contains('966500000009'));
    await t.tap(find.byKey(const Key('chase_btn_list')));
    await settle(t);
    await t.tap(find.byKey(const Key('chase_pick_w5')));
    await settle(t);
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await settle(t);
    final a = server.where('POST', '/api/chase/act').single.$3;
    expect(a['a'], 'pick'); expect(a['arg'], 'w5');
    ChaseWatcher.stop();
    await closeApp(t);
  });

  testWidgets('إذن الشاشة الكاملة: البطاقة تظهر حين يكون مرفوضاً، والزر يفتح صفحة الإذن، وتختفي بعد المنح', (t) async {
    await setupApp(t, user: me(role: 'customer'));
    var granted = false; final opened = <bool>[];
    final old = Native.fullScreenFn;
    Native.fullScreenFn = (open) async { opened.add(open); return open ? 'opened' : (granted ? 'granted' : 'denied'); };
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: FullScreenCard())));
    await settle(t);
    expect(find.byKey(const Key('fullscreen_card')), findsOneWidget);
    await t.tap(find.byKey(const Key('fullscreen_enable')));
    await settle(t);
    expect(opened.contains(true), isTrue);
    granted = true;
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: FullScreenCard(key: ValueKey(2)))));
    await settle(t);
    expect(find.byKey(const Key('fullscreen_card')), findsNothing);
    Native.fullScreenFn = old;
    await closeApp(t);
  });

  testWidgets('على الويب وآيفون والنسخ القديمة لا تظهر البطاقة', (t) async {
    await setupApp(t, user: me(role: 'customer'));
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: FullScreenCard())));
    await settle(t);
    expect(find.byKey(const Key('fullscreen_card')), findsNothing);
    await closeApp(t);
  });

  testWidgets('البديل: الفني القريب يرى «اقبل» ومرحلة «البدلاء» في السلّم (2026-12-10)', (t) async {
    await setupApp(t, user: me(role: 'customer'));
    var n = 0;
    server.on('GET', '/api/chase/mine', (_) => {'items': n == 0 ? [item('open', [
      {'id': 'take', 'label': 'اقبل بـ120 ريال وتوجّه الآن', 'kind': 'post', 'color': 'green'},
      {'id': 'skip', 'label': 'لا أستطيع', 'kind': 'post', 'color': 'red'},
    ])] : []});
    server.on('POST', '/api/chase/act', (_) { n++; return {'ok': true, 'msg': 'أُسند إليك'}; });
    await openApp(t);
    ChaseWatcher.start();
    await settle(t);
    expect(find.text('البدلاء'), findsOneWidget);
    await t.tap(find.byKey(const Key('chase_btn_take')));
    await settle(t);
    expect(server.where('POST', '/api/chase/act').single.$3['a'], 'take');
    ChaseWatcher.stop();
    await closeApp(t);
  });
}
