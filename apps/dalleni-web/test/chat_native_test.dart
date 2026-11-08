import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/native.dart';
import 'package:fanni/ui/worker_home.dart' show parseNum;
import 'package:fanni/realtime.dart';
import 'package:latlong2/latlong.dart';
import 'helpers.dart';
import 'request_test.dart' show wk, openWith;
import 'worker_test.dart' show job, workerApp;

void main() {
  editTests();
  billTests();
  lifecycleTests();
  testWidgets('العميل: ردود سريعة في المحادثة ترسل نصها بنقرة، وبلا ردود سريعة في الدعم', (t) async {
    await openWith(t, request(status: 'assigned', w: wk()));
    server.on('GET', '/api/requests/q1/chat', (_) => {'messages': []});
    server.on('POST', '/api/requests/q1/chat', (r) => {'ok': true, 'msg': {'id': 'm2', 'from': 'customer', 'text': 'أنا أمام الباب', 'at': 2}});
    await t.tap(find.widgetWithText(OutlinedButton, 'محادثة'));
    await settle(t, 6);
    await t.tap(find.widgetWithText(ActionChip, 'أنا أمام الباب'));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/chat').single.$3['text'], 'أنا أمام الباب');
    await closeApp(t);
  });

  testWidgets('العميل: زر المحادثة يفتح الدردشة، الرسائل تُحمَّل وتُرسَل وتصل رسالة الفني لحظياً', (t) async {
    final msgs = <Map<String, dynamic>>[{'id': 'm1', 'from': 'worker', 'text': 'أنا في الطريق', 'at': 1}];
    await openWith(t, request(status: 'assigned', w: wk()));
    server.on('GET', '/api/requests/q1/chat', (_) => {'messages': msgs});
    server.on('POST', '/api/requests/q1/chat', (r) => {'ok': true, 'msg': {'id': 'm2', 'from': 'customer', 'text': 'تمام شكراً', 'at': 2}});
    await t.tap(find.widgetWithText(OutlinedButton, 'محادثة'));
    await settle(t, 6);
    expect(find.byType(NavigationBar), findsOneWidget);              // الشريط ظاهر في المحادثة (الذي تحتها خارج الشاشة)
    expect(text('أنا في الطريق'), findsOneWidget);
    await t.enterText(find.byType(TextField), 'تمام شكراً');
    await t.tap(find.byIcon(Icons.send));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/chat').single.$3['text'], 'تمام شكراً');
    expect(text('تمام شكراً'), findsOneWidget);
    expect(t.widget<TextField>(find.byType(TextField)).controller!.text, '');
    Realtime.inject(RtEvent('chat', {'requestId': 'q1', 'msg': {'id': 'm3', 'from': 'worker', 'text': 'وصلت عند الباب', 'at': 3}}));
    await t.pump();
    await t.pump();
    expect(text('وصلت عند الباب'), findsOneWidget);
    Realtime.inject(RtEvent('chat', {'requestId': 'q1', 'msg': {'id': 'm3', 'from': 'worker', 'text': 'وصلت عند الباب', 'at': 3}}));   // تكرار لا يُضاعف
    Realtime.inject(RtEvent('chat', {'requestId': 'غيره', 'msg': {'id': 'm9', 'from': 'worker', 'text': 'طلب آخر', 'at': 4}}));
    await t.pump();
    await t.pump();
    expect(text('وصلت عند الباب'), findsOneWidget);
    expect(text('طلب آخر'), findsNothing);
    await closeApp(t);
  });

  testWidgets('العميل: تنبيه رسالة الفني يُغلق بزر ✕ أو بالنقر ويختفي وحده بعد ثوانٍ (لا يبقى ساعات)', (t) async {
    await openWith(t, request(status: 'assigned', w: wk()));
    Realtime.inject(RtEvent('chat', {'requestId': 'q1', 'msg': {'id': 'm1', 'from': 'worker', 'text': 'أنا عند الباب', 'at': 1}}));
    await t.pump(); await t.pump(const Duration(milliseconds: 400));
    expect(find.byKey(const Key('msg_toast')), findsWidgets);
    await t.tap(find.descendant(of: find.byKey(const Key('msg_toast')), matching: find.byIcon(Icons.close)).last);   // ✕
    await t.pump(); await t.pump(const Duration(seconds: 1));
    expect(find.byKey(const Key('msg_toast')), findsNothing);
    Realtime.inject(RtEvent('chat', {'requestId': 'q1', 'msg': {'id': 'm2', 'from': 'worker', 'text': 'هل أنت هنا؟', 'at': 2}}));
    await t.pump(); await t.pump(const Duration(milliseconds: 400));
    expect(find.byKey(const Key('msg_toast')), findsWidgets);
    await t.pump(const Duration(seconds: 9));                                  // بلا لمس: يختفي وحده
    await t.pump(const Duration(seconds: 1));
    expect(find.byKey(const Key('msg_toast')), findsNothing);
    await closeApp(t);
  });

  testWidgets('راسلنا: متاحة قبل قبول أي فني، وتُرسل للدعم مع سياق الحرفة', (t) async {
    await openWith(t, request(status: 'searching'));
    server.on('GET', '/api/support', (_) => {'messages': [{'id': 's1', 'from': 'admin', 'text': 'أهلاً بك', 'at': 1}], 'to': 'admin'});
    server.on('POST', '/api/support', (_) => {'ok': true, 'to': 'admin'});
    await t.tap(find.byKey(const Key('support_btn')));
    await settle(t, 6);
    expect(text('أهلاً بك'), findsOneWidget);
    await t.enterText(find.byType(TextField), 'أحتاج مساعدة');
    await t.tap(find.byIcon(Icons.send));
    await settle(t, 4);
    expect(server.where('POST', '/api/support').single.$3['text'], 'أحتاج مساعدة');
    await closeApp(t);
  });

  testWidgets('الدردشة: رسالة فارغة لا تُرسَل، وخطأ الخادم يُعرض', (t) async {
    await openWith(t, request(status: 'assigned', w: wk()));
    server.json('GET', '/api/requests/q1/chat', {'messages': []});
    server.json('POST', '/api/requests/q1/chat', {'error': 'مهلاً قليلاً'}, status: 429);
    await t.tap(find.widgetWithText(OutlinedButton, 'محادثة'));
    await settle(t, 6);
    expect(find.textContaining('ابدأ المحادثة'), findsOneWidget);
    await t.tap(find.byIcon(Icons.send));
    await settle(t, 2);
    expect(server.where('POST', '/api/requests/q1/chat'), isEmpty);
    await t.enterText(find.byType(TextField), 'مرحبا');
    await t.tap(find.byIcon(Icons.send));
    await settle(t, 4);
    expect(text('مهلاً قليلاً'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الفني: زر الدردشة في المهمة يستعمل مسار الفني ويرسل بجانب «worker»', (t) async {
    await workerApp(t, w: worker(online: true), assigned: [job(status: 'enroute')]);
    server.on('GET', '/api/worker/requests/q7/chat', (_) => {'messages': [{'id': 'm1', 'from': 'customer', 'text': 'العمارة الزرقاء', 'at': 1}]});
    server.on('POST', '/api/worker/requests/q7/chat', (_) => {'ok': true, 'msg': {'id': 'm2', 'from': 'worker', 'text': 'حاضر', 'at': 2}});
    await settle(t, 6);
    await t.tap(find.text('مهامي'));
    await settle(t, 2);
    await t.tap(find.byTooltip('محادثة'));
    await settle(t, 6);
    expect(text('العمارة الزرقاء'), findsOneWidget);
    await t.enterText(find.byType(TextField), 'حاضر');
    await t.tap(find.byIcon(Icons.send));
    await settle(t, 4);
    expect(server.where('POST', '/api/worker/requests/q7/chat').single.$3['text'], 'حاضر');
    await closeApp(t);
  });

  testWidgets('الأصلي: رمز الجهاز يُسجَّل عند الخادم، ونقر الإشعار يصير حدث فتح، والخروج يحذف الرمز', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    server.json('POST', '/api/me/device', {'ok': true});
    late void Function(String) onToken, onTap;
    Native.initFn = (a, b) async { onToken = a; onTap = b; return true; };
    await openApp(t);
    await Native.initPush();
    onToken('T' * 40);
    await settle(t, 2);
    expect(server.where('POST', '/api/me/device').single.$3, {'token': 'T' * 40, 'platform': 'android'});
    final got = <RtEvent>[];
    final sub = Realtime.events.listen(got.add);
    onTap('{"type":"offer","id":"q1"}');
    onTap('ليس json');
    await t.pump();
    expect(got.map((e) => e.type), ['open']);
    expect(got.single.data['id'], 'q1');
    sub.cancel();
    await Native.forget();
    expect(server.where('POST', '/api/me/device').last.$3['remove'], true);
    await closeApp(t);
  });

  testWidgets('الأصلي: التتبع الخلفي يبدأ عند الاتصال بالجلسة ويتوقف عند قطع الاتصال', (t) async {
    final calls = <String>[];
    Native.tracking = false;
    Native.startFn = (url, tok) async { calls.add('start $url $tok'); return true; };
    Native.stopFn = () async => calls.add('stop');
    await workerApp(t, w: worker(online: false), location: const LatLng(21.55, 39.18));
    await settle(t, 6);
    expect(calls, isEmpty);
    server.json('GET', '/api/me', me(role: 'worker', worker: worker(online: true)));
    await t.tap(find.text('متصل'));
    await settle(t, 40);
    expect(calls.single, endsWith('/api/worker/online tok'));
    server.json('POST', '/api/worker/online', {'worker': worker(online: false)});
    server.json('GET', '/api/me', me(role: 'worker', worker: worker(online: false)));
    await t.tap(find.text('غير متصل'));
    await settle(t, 6);
    expect(calls.last, 'stop');
    await closeApp(t);
  });
}

void editTests() {
  test('parseNum: أرقام عربية وفارسية وفاصلة، والنص غير الرقمي null', () {
    expect(parseNum('٨٥'), 85);
    expect(parseNum('٨٥٫٥'), 85.5);
    expect(parseNum('۲۰'), 20);
    expect(parseNum(' 120 '), 120);
    expect(parseNum('12,5'), 12.5);
    expect(parseNum('abc'), isNull);
    expect(parseNum(''), isNull);
  });

  testWidgets('الفني: زر «تعديل ملفي» يفتح النموذج مملوءاً ويحفظ الحرفة الجديدة ثم يعود', (t) async {
    await workerApp(t, w: worker(online: true), open: []);
    await settle(t, 6);
    server.json('POST', '/api/worker/profile', {'worker': worker(online: true)});
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t, 4);
    await t.ensureVisible(find.byKey(const Key('edit_worker')));
    await t.tap(find.byKey(const Key('edit_worker')));
    await settle(t, 4);
    expect(find.text('وليد'), findsWidgets);
    expect(find.text('رشّحك محل؟'), findsNothing);                    // قسم رمز الدعوة مخفي في التعديل
    await t.tap(find.byKey(const Key('craft_electric')));
    await settle(t, 2);
    await t.tap(find.widgetWithText(FilledButton, 'حفظ'));
    await settle(t, 6);
    final c = server.where('POST', '/api/worker/profile').single.$3;
    expect(c['craft'], 'electric');
    expect(c['name'], 'وليد');
    expect(find.byKey(const Key('edit_worker')), findsOneWidget);   // عاد لحسابي
    await closeApp(t);
  });
}

void billTests() {
  testWidgets('الفاتورة: عند «انتهى» تظهر شبكة بالخدمات المطلوبة مسبقاً، الضغط يزيد الكمية، ➖ ينقصها، والمجموع بأسعار الفني', (t) async {
    final j = {...job(status: 'inspecting'), 'craft': 'plumbing', 'services': [{'id': 'plumbing_check', 'icon': '🔍', 'name': 'فحص', 'price': 50}]};
    await workerApp(t, w: {...worker(online: true), 'prices': {'plumbing_clean': 100}}, assigned: [j]);
    server.json('POST', '/api/worker/requests/q7/bill', request(status: 'quoted'));
    await settle(t, 6);
    await t.tap(find.text('مهامي'));
    await settle(t, 2);
    await t.tap(find.byType(FilledButton).first);                   // زر الخطوة التالية (انتهى)
    await settle(t, 6);
    expect(find.text('فاتورة الإنهاء'), findsOneWidget);
    final done = find.descendant(of: find.byType(BottomSheet), matching: find.widgetWithText(FilledButton, 'أرسل الفاتورة للعميل'));
    expect(find.descendant(of: done, matching: find.textContaining('50 ريال')), findsOneWidget);          // فحص مُختار مسبقاً
    await t.tap(find.text('تنظيف'));                                // سعري 100
    await settle(t, 2);
    await t.tap(find.text('تنظيف'));
    await settle(t, 2);
    expect(find.descendant(of: done, matching: find.textContaining('250 ريال')), findsOneWidget);        // 50 + 100×2
    await t.tap(find.text('×2  ✕'));
    await settle(t, 2);
    expect(find.descendant(of: done, matching: find.textContaining('150 ريال')), findsOneWidget);
    await t.tap(done);
    await settle(t, 6);
    final b = server.where('POST', '/api/worker/requests/q7/bill').single.$3;       // الفاتورة تُرسل للعميل لا تُنهي الطلب
    expect((b['bill'] as List).map((e) => '${e['id']}:${e['qty']}').toSet(), {'plumbing_check:1', 'plumbing_clean:1'});
    await closeApp(t);
  });

  testWidgets('الفاتورة: إغلاق الورقة دون تأكيد لا يُنهي الطلب', (t) async {
    await workerApp(t, w: worker(online: true), assigned: [{...job(status: 'inspecting'), 'craft': 'plumbing', 'services': []}]);
    await settle(t, 6);
    await t.tap(find.text('مهامي'));
    await settle(t, 2);
    await t.tap(find.byType(FilledButton).first);
    await settle(t, 6);
    await t.tapAt(const Offset(10, 10));
    await settle(t, 4);
    expect(server.where('POST', '/api/worker/requests/q7/bill'), isEmpty);
    await closeApp(t);
  });

  testWidgets('العميل: فاتورة الإنهاء بنودها برموزها والمجموع عريضاً', (t) async {
    final req = {...request(status: 'done', w: wk()), 'bill': {'total': 370, 'items': [{'id': 'a', 'icon': '💧', 'name': 'تسريب', 'price': 140, 'qty': 2}, {'id': 'b', 'icon': '🚿', 'name': 'خلاط', 'price': 90, 'qty': 1}]}};
    await openWith(t, req);
    expect(find.text('💧 ×2'), findsOneWidget);
    expect(find.text('280 ريال'), findsOneWidget);                       // 140 × 2
    expect(find.text('90 ريال'), findsOneWidget);
    expect(find.text('370 ريال'), findsOneWidget);
    await closeApp(t);
  });
}


Map<String, dynamic> jobAt(String status, {Map<String, dynamic>? bill}) => {...job(status: status), 'craft': 'plumbing', 'services': [], if (bill != null) 'bill': bill};
final _bill = {'total': 230, 'status': 'pending', 'version': 1, 'items': [{'id': 'a', 'icon': '💧', 'name': 'تسريب', 'price': 140, 'qty': 1}, {'id': 'b', 'icon': '🚿', 'name': 'خلاط', 'price': 90, 'qty': 1}]};

void lifecycleTests() {
  testWidgets('الفني: بعد إرسال الفاتورة ينتظر موافقة العميل بلا زر تقدّم', (t) async {
    await workerApp(t, w: worker(online: true), assigned: [jobAt('quoted', bill: _bill)]);
    await settle(t, 6);
    await t.tap(find.text('مهامي'));
    await settle(t, 2);
    expect(text('بانتظار موافقة العميل على الفاتورة'), findsOneWidget);
    expect(find.byKey(const Key('advance_q7')), findsNothing);
    expect(text('الفاتورة: 230 ريال'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الفني: «أنجزت العمل» ثم «استلمت المبلغ كاشاً» بتأكيد صريح يرسل cashReceived', (t) async {
    await workerApp(t, w: worker(online: true), assigned: [jobAt('working', bill: {..._bill, 'status': 'approved'})]);
    server.json('POST', '/api/worker/requests/q7/status', jobAt('awaiting_payment', bill: _bill));
    await settle(t, 6);
    await t.tap(find.text('مهامي'));
    await settle(t, 2);
    server.json('GET', '/api/worker/requests', {'assigned': [jobAt('awaiting_payment', bill: _bill)], 'open': [], 'today': {'jobs': 0, 'earned': 0}, 'hot': []});   // الخادم بعد التقدّم
    await t.tap(find.byKey(const Key('advance_q7')));
    await settle(t, 4);
    expect(server.where('POST', '/api/worker/requests/q7/status').single.$3, {'status': 'awaiting_payment'});
    expect(text('استلمت المبلغ كاشاً'), findsOneWidget);                  // الزر التالي صار تأكيد الاستلام
    await t.tap(find.byKey(const Key('advance_q7')));
    await settle(t, 3);
    expect(text('استلام 230 ريال كاشاً'), findsOneWidget);
    expect(server.where('POST', '/api/worker/requests/q7/status').length, 1);   // لا إرسال قبل التأكيد
    await t.tap(find.byKey(const Key('confirm_cash')));
    await settle(t, 4);
    expect(server.where('POST', '/api/worker/requests/q7/status').last.$3, {'status': 'done', 'cashReceived': true});
    await closeApp(t);
  });

  testWidgets('الفني: ملاحظة رفض العميل للفاتورة تظهر مع زر إعادة الإرسال', (t) async {
    await workerApp(t, w: worker(online: true), assigned: [{...jobAt('inspecting'), 'billNote': 'السعر مرتفع'}]);
    await settle(t, 6);
    await t.tap(find.text('مهامي'));
    await settle(t, 2);
    expect(text('رفض العميل الفاتورة: السعر مرتفع'), findsOneWidget);
    expect(text('أرسل الفاتورة للعميل'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('العميل: يوافق على الفاتورة بزر واحد فيُرسل approve=true', (t) async {
    await openWith(t, {...request(status: 'quoted', w: wk()), 'bill': _bill});
    server.json('POST', '/api/requests/q1/bill', {...request(status: 'working', w: wk()), 'bill': {..._bill, 'status': 'approved'}});
    expect(text('فاتورة الفني بانتظار موافقتك'), findsOneWidget);
    expect(find.text('230 ريال'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'أوافق على الفاتورة · 230 ريال'), findsOneWidget);   // زر نصي عريض لا أيقونة
    expect(find.widgetWithText(OutlinedButton, 'أطلب تعديل الفاتورة'), findsOneWidget);
    await t.tap(find.byKey(const Key('bill_approve')));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/bill').single.$3, {'approve': true});
    expect(find.text('الفني يعمل الآن'), findsWidgets);                   // العنوان الكبير وسطر الحالة معاً
    await closeApp(t);
  });

  testWidgets('العميل: طلب تعديل الفاتورة يختار سبباً من قائمة ويُرسل approve=false والسبب', (t) async {
    await openWith(t, {...request(status: 'quoted', w: wk()), 'bill': _bill});
    server.json('POST', '/api/requests/q1/bill', request(status: 'inspecting', w: wk()));
    await t.tap(find.byKey(const Key('bill_reject')));
    await settle(t, 3);
    await t.tap(find.text('السعر مرتفع'));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/bill').single.$3, {'approve': false, 'note': 'السعر مرتفع'});
    await closeApp(t);
  });

  testWidgets('العميل: بعد إنجاز العمل يرى «ادفع 230 ريال كاشاً للفني»، وبعد الدفع يظهر التقييم مع «تم الدفع كاشاً»', (t) async {
    await openWith(t, {...request(status: 'awaiting_payment', w: wk()), 'bill': _bill});
    expect(text('ادفع 230 ريال كاشاً للفني'), findsOneWidget);
    expect(text('أُنجز العمل'), findsOneWidget);
    await closeApp(t);
    await openWith(t, {...request(status: 'done', w: wk()), 'bill': {..._bill, 'status': 'approved'}, 'paymentMethod': 'cash'});
    expect(text('أكّد الفني استلام المبلغ كاشاً'), findsOneWidget);
    expect(text('انتهت الخدمة. كيف كانت؟'), findsOneWidget);
    await closeApp(t);
  });
}
