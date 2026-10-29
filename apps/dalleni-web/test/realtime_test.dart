import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/realtime.dart';
import 'package:fanni/native.dart';
import 'package:latlong2/latlong.dart';
import 'helpers.dart';
import 'request_test.dart' show wk, offer, openWith;
import 'worker_test.dart' show openReq, workerApp;
import 'staff_test.dart' show staffApp, nav, goTab;

void main() {
  testWidgets('الاتصال: يطلب تذكرة، يفتح البث بها، ويمرّر الأحداث ويحدّث حالة «مباشر»', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    await openApp(t);
    expect(server.where('POST', '/api/stream/ticket').length, 1);
    expect(rtFake.urls.single, endsWith('/api/stream?t=t1'));
    expect(Realtime.connected, false);
    rtFake.onOpen!();
    expect(Realtime.connected, true);
    final got = <RtEvent>[];
    final sub = Realtime.events.listen(got.add);
    rtFake.onEvent!('request', jsonEncode({'id': 'q1', 'status': 'open'}));
    await t.pump();
    expect(got.single.type, 'request');
    expect(got.single.data['status'], 'open');
    rtFake.onEvent!('request', 'ليس JSON');                 // حدث تالف يُهمل بلا انهيار
    await t.pump();
    expect(got.length, 1);
    sub.cancel();                                            // دون await: في FakeAsync يعلّق الانتظار
    await closeApp(t);
  });

  testWidgets('انقطاع الاتصال: يصير غير مباشر ثم يعيد الاتصال بتذكرة جديدة تلقائياً', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    await openApp(t);
    rtFake.onOpen!();
    expect(Realtime.connected, true);
    rtFake.onError!();
    await t.pump();
    expect(Realtime.connected, false);
    expect(rtFake.handles.first.closed, true);
    await t.pump(const Duration(milliseconds: 250));
    await settle(t, 4);
    expect(rtFake.urls.length, 2);                           // اتصال جديد
    expect(server.where('POST', '/api/stream/ticket').length, 2);   // بتذكرة جديدة (التذكرة تُستعمل مرة)
    await closeApp(t);
  });

  testWidgets('الخروج: يغلق قناة الدفع ولا يعيد الاتصال', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    await openApp(t);
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t);
    await t.tap(find.byKey(const Key('logout')));
    await settle(t, 10);
    expect(rtFake.handles.single.closed, true);
    await t.pump(const Duration(seconds: 1));
    expect(rtFake.urls.length, 1);
    await closeApp(t);
  });

  testWidgets('العميل: العروض والقبول وحالة الطريق تظهر فور الدفع دون انتظار الاستطلاع', (t) async {
    await openWith(t, request());
    expect(text('جارٍ البحث عن أفضل فني لك'), findsOneWidget);
    rtFake.onOpen!();
    await t.pump();
    expect(text('مباشر'), findsOneWidget);                   // المؤشر الأخضر
    // عرضان يصلان
    Realtime.inject(RtEvent('request', request(status: 'open', offers: [offer('b1', 'سالم', 90, 15, best: true), offer('b2', 'أبو خالد', 150, 20)])));
    await t.pump();
    expect(text('وصلك عروض، اختر الفني المناسب'), findsOneWidget);
    expect(find.text('الأفضل'), findsOneWidget);
    expect(server.where('GET', '/api/requests/q1').length, 1);   // لم يُسأل الخادم ثانية
    // قبول ثم تحرّك الفني
    Realtime.inject(RtEvent('request', request(status: 'enroute', w: wk())));
    await t.pump();
    expect(text('على بعد 2.4 كم'), findsOneWidget);
    Realtime.inject(RtEvent('workerLocation', {'requestId': 'q1', 'lat': 21.546, 'lng': 39.175, 'distanceKm': 0.8, 'etaMin': 2}));
    await t.pump();
    expect(text('على بعد 0.8 كم'), findsOneWidget);
    expect(server.where('GET', '/api/requests/q1').length, 1);
    await closeApp(t);
  });

  testWidgets('العميل: أحداث طلب آخر أو موقع فني لطلب آخر لا تغيّر الشاشة', (t) async {
    await openWith(t, request(status: 'enroute', w: wk()));
    Realtime.inject(RtEvent('request', {...request(status: 'done'), 'id': 'other'}));
    Realtime.inject(RtEvent('workerLocation', {'requestId': 'other', 'lat': 1, 'lng': 1, 'distanceKm': 9.9, 'etaMin': 99}));
    await t.pump();
    expect(text('على بعد 2.4 كم'), findsOneWidget);
    expect(text('9.9'), findsNothing);
    await closeApp(t);
  });

  testWidgets('العميل: تحديث الطلب النشط على الرئيسية فور الدفع', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/requests/active', {'request': null});
    await openApp(t);
    expect(find.widgetWithText(FilledButton, 'عرض طلبي الحالي'), findsNothing);
    final before = server.where('GET', '/api/requests/active').length;
    server.json('GET', '/api/requests/active', {'request': request(status: 'open')});
    Realtime.inject(RtEvent('request', request(status: 'open')));
    await settle(t, 4);
    expect(server.where('GET', '/api/requests/active').length, before + 1);
    expect(text('مكيفات — بانتظار عروض الفنيين'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الفني: طلب جديد يظهر فوراً بصوت وهزة وإشعار، ولا يتكرر، ويختفي عند الإغلاق', (t) async {
    await workerApp(t, w: worker(online: true), open: []);
    await settle(t, 8);                                      // انتهاء التهيئة والاستطلاع الأول
    expect(text('لا طلبات قريبة الآن'), findsOneWidget);
    expect(rtFake.awake, true);                              // الشاشة تبقى مضاءة أثناء الاتصال
    final b0 = rtFake.beeps;
    final pushed = <String>[];
    Native.notifyFn = (t0, b) async { pushed.add('$t0|$b'); return true; };
    Realtime.inject(RtEvent('newRequest', openReq(id: 'n1')));
    await t.pump();
    await t.pump();
    expect(text('تسريب تحت المغسلة'), findsOneWidget);
    expect(find.text('طلب جديد'), findsOneWidget);                       // النافذة المنبثقة
    expect(find.text('سباكة · على بعد 0.6 كم'), findsOneWidget);
    expect(rtFake.beeps, b0 + 1);
    expect(rtFake.vibes, greaterThan(0));
    expect(pushed, ['طلب جديد: سباكة|على بعد 0.6 كم']);                   // إشعار محلي بصوت واهتزاز في الشريط
    Realtime.inject(RtEvent('newRequest', openReq(id: 'n1')));         // نفس الطلب مرتين
    await t.pump();
    await t.pump();
    expect(text('تسريب تحت المغسلة'), findsOneWidget);
    expect(rtFake.beeps, b0 + 1);
    Realtime.inject(RtEvent('requestClosed', {'id': 'n1'}));
    await t.pump();
    await t.pump();
    expect(text('تسريب تحت المغسلة'), findsNothing);
    await closeApp(t);
    expect(rtFake.awake, false);                              // تُحرَّر عند مغادرة الشاشة
  });

  testWidgets('الفني: الطلب الأقرب أولاً، وحدث «تم قبولك» يحدّث مهامي فوراً', (t) async {
    await workerApp(t, w: worker(online: true), open: []);
    await settle(t, 8);
    Realtime.inject(RtEvent('newRequest', {...openReq(id: 'far'), 'distanceKm': 4.0, 'desc': 'بعيد'}));
    Realtime.inject(RtEvent('newRequest', {...openReq(id: 'near'), 'distanceKm': 0.3, 'desc': 'قريب'}));
    await t.pump();
    await t.pump();
    final names = t.widgetList<Text>(find.byType(Text)).map((w) => w.data).whereType<String>().toList();
    expect(names.indexOf('قريب') < names.indexOf('بعيد'), true);
    final before = server.where('GET', '/api/worker/requests').length;
    server.json('GET', '/api/worker/requests', {'assigned': [{'id': 'q7', 'craft': 'plumbing', 'desc': 'مهمة', 'status': 'assigned', 'lat': 21.5, 'lng': 39.1, 'customerPhone': '966507000001'}], 'open': [], 'today': {'jobs': 0, 'earned': 0}, 'hot': []});
    Realtime.inject(RtEvent('assigned', {'id': 'q7'}));
    await settle(t, 4);
    expect(server.where('GET', '/api/worker/requests').length, greaterThan(before));
    expect(find.text('مهامي'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الفني: موقعه يُرسل بوتيرة أسرع أثناء مهمة نشطة', (t) async {
    await workerApp(t, w: worker(online: true), location: const LatLng(21.55, 39.18), assigned: [
      {'id': 'q7', 'craft': 'plumbing', 'desc': 'مهمة', 'status': 'enroute', 'lat': 21.5, 'lng': 39.1, 'customerPhone': '966507000001'}]);
    await t.pump(const Duration(seconds: 9));
    await t.pump(const Duration(seconds: 1));
    final posts = server.where('POST', '/api/worker/online').where((c) => c.$3.containsKey('lat')).length;
    expect(posts, greaterThanOrEqualTo(2));                  // مرتان على الأقل خلال ~9 ثوانٍ
    await closeApp(t);
  });

  testWidgets('الموظف: حدث التنبيهات يحدّث الشارات ويُصدر صوتاً ويعرض عنوان الجديد ويعيد تحميل التبويب', (t) async {
    await staffApp(t);
    final b0 = rtFake.beeps;
    final before = server.where('GET', '/api/admin/actions').length;
    server.json('GET', '/api/admin/actions', {'cards': [{'key': 'stuck', 'icon': 'assignment_late', 'title': 'طلبات تحتاج تدخلك', 'count': 5, 'go': 'alerts', 'sev': 'critical', 'tops': []}]});
    Realtime.inject(RtEvent('alerts', {'alerts': 5, 'manualPending': 7, 'fresh': [{'title': 'نزاع جديد من عميل', 'sev': 'critical'}]}));
    await settle(t, 4);
    expect(text('نزاع جديد من عميل'), findsWidgets);
    expect(find.descendant(of: find.byType(NavigationBar), matching: find.text('5')), findsOneWidget);
    expect(find.descendant(of: find.byType(NavigationBar), matching: find.text('7')), findsOneWidget);
    expect(rtFake.beeps, b0 + 1);
    expect(server.where('GET', '/api/admin/actions').length, greaterThan(before));
    await closeApp(t);
  });

  testWidgets('الموظف: تنبيه بلا جديد لا يُصدر صوتاً، ورسالة محادثة جديدة تعيد تحميل المحادثات', (t) async {
    await staffApp(t);
    await goTab(t, 'المحادثات');
    await settle(t);
    final b0 = rtFake.beeps;
    Realtime.inject(RtEvent('alerts', {'alerts': 2, 'manualPending': 3, 'fresh': []}));
    await t.pump();
    expect(rtFake.beeps, b0);
    final before = server.where('GET', '/api/admin/convos').length;
    Realtime.inject(RtEvent('convo', {'phone': '966500000011'}));
    await settle(t, 4);
    expect(server.where('GET', '/api/admin/convos').length, greaterThan(before));
    await closeApp(t);
  });
}
