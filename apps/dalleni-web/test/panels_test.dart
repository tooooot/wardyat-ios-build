import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'helpers.dart';
import 'package:fanni/ui/worker_profile.dart' show profileTodo;

Future<void> workerWith(WidgetTester t, Map<String, dynamic> extra) async {
  final w = {...worker(online: true), ...extra};
  final u = me(role: 'worker', worker: w);
  await setupApp(t, user: u, workerMode: true, location: const LatLng(21.54, 39.17));
  server.json('GET', '/api/me', u);
  server.json('GET', '/api/worker/requests', {'assigned': [], 'open': [], 'today': {'jobs': 0, 'earned': 0}, 'hot': []});
  server.json('POST', '/api/worker/online', {'worker': w});
  await openApp(t);
}

void main() {
  testWidgets('العميل يتصفح الأسعار: تقريبي ونطاق فعلي، والضغط يفتح الطلب بالخدمة مختارة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/requests/active', {'request': null});
    server.json('GET', '/api/prices', {
      'craft': 'ac', 'nearby': 4,
      'items': [
        {'id': 'ac_check', 'icon': '🔍', 'name': 'فحص', 'price': 50},
        {'id': 'ac_clean', 'icon': '🧼', 'name': 'تنظيف', 'price': 80, 'from': 60, 'to': 100, 'n': 4},
      ],
    });
    await openApp(t);
    await t.tap(find.byKey(const Key('nav_prices')));
    await settle(t, 6);
    expect(text('50'), findsOneWidget);                              // بلا «≈» ولا «تقريبي» مكررة على كل بطاقة
    expect(text('60–100'), findsOneWidget);
    expect(text('ريال · من 4 فنيين'), findsOneWidget);
    expect(find.textContaining('قرب موقعك 4 فنيين موثّقين'), findsOneWidget);
    expect(find.textContaining('ريال · تقريبي'), findsNothing);
    await t.tap(find.byKey(const Key('price_ac_clean')));
    await settle(t, 6);
    expect(find.byKey(const Key('send')), findsOneWidget);          // نموذج الطلب مفتوح
    await closeApp(t);
  });

  testWidgets('قائمتي: إضافة خدمة خاصة تُرسل للخادم', (t) async {
    await workerWith(t, {'myServices': []});
    server.json('POST', '/api/worker/myservice', {'worker': worker(online: true)});
    await t.tap(find.byKey(const Key('nav_menu')));
    await settle(t, 6);
    expect(text('لا خدمات خاصة بعد. أضف ما تقدّمه ولا تجده في القائمة.'), findsOneWidget);
    await t.tap(find.byKey(const Key('add_own')));
    await settle(t);
    await t.enterText(find.byKey(const Key('own_name')), 'غسيل خزان');
    await t.enterText(find.byKey(const Key('own_price')), '300');
    await t.tap(find.byKey(const Key('own_save')));
    await settle(t);
    final c = server.where('POST', '/api/worker/myservice').single.$3;
    expect(c['name'], 'غسيل خزان');
    expect(c['price'], 300);
    await closeApp(t);
  });

  testWidgets('ملفي: السيارة بانتظار الاعتماد تظهر بحالتها، ونصف القطر مقروء، ولا ساعات عمل', (t) async {
    await workerWith(t, {'hasCar': true, 'hasCarOk': false, 'vehicle': {'type': 'هيلوكس', 'color': 'أبيض', 'plate': '1234', 'status': 'pending', 'hasImage': true}, 'radiusKm': 8});
    await t.tap(find.byKey(const Key('nav_profile')));
    await settle(t, 6);
    expect(text('بانتظار اعتماد الإدارة'), findsOneWidget);
    expect(text('تصلك الطلبات ضمن 8 كم من موقعك.'), findsOneWidget);
    expect(find.textContaining('ساعات العمل'), findsNothing);   // الاتصال بزر «متصل» لا بساعات
    await closeApp(t);
  });

  testWidgets('ملفي: مؤشر الاكتمال يعدّ الناقص ويذكره، والسيارة اختيارية', (t) async {
    await workerWith(t, {});
    await t.tap(find.byKey(const Key('nav_profile')));
    await settle(t, 6);
    expect(text('اكتمال ملفك: 1 من 4'), findsOneWidget);                 // الكفيل غير مطلوب فقط
    expect(find.textContaining('أضف صورتك الشخصية'), findsOneWidget);
    expect(find.textContaining('وثّق هويتك'), findsOneWidget);
    expect(find.textContaining('معرض أعمالك'), findsOneWidget);
    expect(text('سيارتي (اختياري)'), findsOneWidget);
    expect(text('اختيارية · لم تضف سيارة'), findsOneWidget);
    await closeApp(t);
  });

  test('ملفي: نواقص الملف تُحسب من أربعة بنود، والمكتمل بلا نواقص', () {
    expect(profileTodo({'photo': null, 'idStatus': 'none'}, const []).length, 3);
    expect(profileTodo({'photo': '/p.png', 'idStatus': 'approved', 'needsSponsor': true}, const ['g']), ['أكمل بيانات الكفيل (من «بياناتي»)']);
    expect(profileTodo({'photo': '/p.png', 'idStatus': 'approved', 'needsSponsor': false}, const ['g']), isEmpty);
  });

  testWidgets('«قائمتي»: خدماتي الخاصة أولاً، ولا زر اقتراح قديم', (t) async {
    await workerWith(t, {'myServices': [{'id': 'm_1', 'icon': '🛢️', 'name': 'غسيل خزان', 'price': 300}]});
    await t.tap(find.byKey(const Key('nav_menu')));
    await settle(t, 6);
    expect(find.byKey(const Key('own_m_1')), findsOneWidget);
    expect(find.byKey(const Key('suggest_service')), findsNothing);
    expect(t.getTopLeft(find.byKey(const Key('own_m_1'))).dy, lessThan(t.getTopLeft(find.byKey(const Key('svc_plumbing_check'))).dy));
    await closeApp(t);
  });
}
