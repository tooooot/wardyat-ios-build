import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/native.dart';
import 'package:fanni/main.dart' show session;
import 'package:latlong2/latlong.dart';
import 'package:fanni/ui/widgets.dart';
import 'package:fanni/ui/notices.dart';
import 'package:fanni/ui/worker_home.dart';
import 'helpers.dart';

Map<String, dynamic> openReq({String id = 'q9', num minutes = 25}) => {
      'id': id, 'craft': 'plumbing', 'desc': 'تسريب تحت المغسلة', 'lat': 21.55, 'lng': 39.18, 'distanceKm': 0.6,
      'createdAt': DateTime.now().millisecondsSinceEpoch - 60000, 'expiresAt': DateTime.now().millisecondsSinceEpoch + minutes * 60000, 'offers': 2, 'myOffer': null,
    };

Map<String, dynamic> job({String status = 'assigned'}) => {
      'id': 'q7', 'craft': 'plumbing', 'desc': 'تغيير خلاط', 'status': status, 'lat': 21.55, 'lng': 39.18, 'customerPhone': '966507000001',
    };

Future<void> workerApp(WidgetTester t, {Map<String, dynamic>? w, List open = const [], List assigned = const [], Map<String, dynamic>? today, LatLng? location, Map<String, dynamic>? who}) async {
  final u = who ?? me(role: 'worker', worker: w);
  await setupApp(t, user: u, workerMode: true, location: location);
  server.json('GET', '/api/me', u);
  server.json('GET', '/api/worker/requests', {'assigned': assigned, 'open': open, 'today': today ?? {'jobs': 0, 'earned': 0}, 'hot': []});
  server.json('POST', '/api/worker/online', {'worker': worker(online: true)});
  await openApp(t);
}

void main() {
  testWidgets('محل أقرب: «أبقى» يرسل الرفض', (t) async {
    await workerApp(t, w: {...worker(), 'shop': {'name': 'البعيد', 'verified': true, 'nearer': {'partnerId': 'n', 'name': 'القريب', 'km': 1.2}}});
    server.json('POST', '/api/worker/nearer', {'worker': worker()});
    await t.ensureVisible(find.byKey(const Key('nearer_stay')));
    await t.tap(find.byKey(const Key('nearer_stay')));
    await settle(t, 5);
    expect(server.where('POST', '/api/worker/nearer').single.$3, {'move': false});
    await closeApp(t);
  });

  testWidgets('الإشعارات: العاجل بطاقة بارزة، والفارغة تقول لا شيء', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/notices', {'items': [{'kind': 'shop_ticket', 'title': 'بلاغ على فريقك', 'sub': 'سالم', 'urgent': true}, {'kind': 'pending_worker', 'title': 'نادر ينتظر قبولك', 'sub': 'سباكة'}]});
    await t.pumpWidget(const MaterialApp(home: NoticesScreen()));
    await settle(t);
    expect(find.byKey(const Key('notice_first')), findsOneWidget);
    expect(find.text('نادر ينتظر قبولك'), findsOneWidget);
    server.json('GET', '/api/me/notices', {'items': []});
    await t.pumpWidget(const SizedBox());
    await t.pumpWidget(const MaterialApp(home: NoticesScreen()));
    await settle(t);
    expect(find.byKey(const Key('notices_empty')), findsOneWidget);
    await closeApp(t);
  });

  accountTests();
  sponsorTests();
  arrivalTests();
  workerReportTests();
  shellTests();
  financeTests();
  idCodeTests();
  testWidgets('فني بلا ملف: نموذج الملف، والحفظ يرسل الاسم والحرفة ثم تظهر لوحته', (t) async {
    await setupApp(t, user: me(role: 'worker'), workerMode: true);
    server.json('GET', '/api/me', me(role: 'worker', worker: worker(verified: false)));
    server.json('GET', '/api/worker/requests', {'assigned': [], 'open': [], 'today': {'jobs': 0, 'earned': 0}, 'hot': []});
    server.json('POST', '/api/worker/profile', {'worker': worker(verified: false)});
    await openApp(t);
    expect(text('ما حرفتك؟'), findsOneWidget);
    expect(text('يقبلك محل'), findsOneWidget);
    expect(find.byType(TextField), findsNothing);                  // الاسم والجوال من الحساب بطاقة، ولا كفيل ولا رمز
    expect(find.byKey(const Key('sponsor_name')), findsNothing);
    await t.tap(find.byKey(const Key('name_change')));
    await settle(t);
    await t.enterText(find.byKey(const Key('worker_name')), 'وليد');
    await t.tap(find.byKey(const Key('craft_plumbing')));
    await t.ensureVisible(find.byKey(const Key('profile_save')));
    await t.tap(find.byKey(const Key('profile_save')));
    await settle(t, 20);
    final b = server.where('POST', '/api/worker/profile').single.$3;
    expect(b['name'], 'وليد');
    expect(b['craft'], 'plumbing');
    expect(b.containsKey('sponsorName'), false);
    expect(text('قيد التوثيق'), findsWidgets);
    await closeApp(t);
  });

  testWidgets('ملف الفني: لا خانة رمز دعوة، والربط بالرابط وحده', (t) async {
    await setupApp(t, user: me(role: 'worker'), workerMode: true);
    await openApp(t);
    await settle(t);
    expect(find.widgetWithText(TextField, 'لدي رمز دعوة'), findsNothing);
    expect(text('رشّحك محل؟'), findsNothing);
    await closeApp(t);
  });

  final svc = [{'id': 'pl_leak', 'icon': '💧', 'name': 'تسريب', 'price': 100}, {'id': 'pl_mixer', 'icon': '🚿', 'name': 'خلاط', 'price': 90}];

  testWidgets('اللوحة: أجر اليوم، تبويبات الرموز بعدّاديها، وبطاقة الطلب بمسافتها وأيقونات خدماتها وسعر قائمتي', (t) async {
    await workerApp(t, w: worker(), open: [{...openReq(), 'services': svc, 'quote': 190}], assigned: [job()], today: {'jobs': 3, 'earned': 340});
    expect(text('340 ريال'), findsNothing, reason: 'أثناء وجود طلب: الشاشة للمهمة وحدها، والإحصاء ينتظر');
    expect(text('3 أعمال'), findsNothing);
    expect(find.text('الجديد'), findsOneWidget);
    expect(find.text('مهامي'), findsOneWidget);
    expect(find.byKey(const Key('nav_menu')), findsOneWidget);
    expect(text('سباكة'), findsWidgets);
    expect(text('0.6 كم'), findsOneWidget);
    expect(find.byIcon(Icons.water_drop_outlined), findsOneWidget);
    expect(find.byIcon(Icons.shower_outlined), findsOneWidget);
    expect(text('190 ريال'), findsOneWidget);
    expect(find.text('الأقرب'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('اللوحة: بلا طلب جارٍ ولا جديد يظهر أجر اليوم', (t) async {
    await workerApp(t, w: worker(), open: [], assigned: [], today: {'jobs': 3, 'earned': 340});
    expect(text('340 ريال'), findsOneWidget);
    expect(text('3 أعمال'), findsOneWidget);
    await closeApp(t);
  });

  Future<void> openOffer(WidgetTester t) async {
    await t.tap(find.byWidgetPredicate((w) => w.key is ValueKey && w.key.toString().contains('offer_')).first);
    await settle(t);
  }

  testWidgets('العرض: سعر قائمتي بزر، والوقت يُختار، ويتعذّر بعد انتهاء الوقت', (t) async {
    await workerApp(t, w: worker(), open: [{...openReq(), 'services': svc, 'quote': 190}, {...openReq(id: 'q8', minutes: -1), 'services': svc, 'quote': 190}]);
    server.json('POST', '/api/worker/requests/q9/offer', {'ok': true});
    await openOffer(t);
    expect(find.byKey(const Key('offer_free')), findsNothing);              // بلا سيارة لا زر مجاني
    expect(text('الكشف المجاني يظهرك أولاً'), findsOneWidget);
    await t.tap(find.byKey(const Key('eta_30')));
    await t.tap(find.byKey(const Key('offer_quote')));
    await settle(t);
    final b = server.where('POST', '/api/worker/requests/q9/offer').single.$3;
    expect(b['price'], 190);
    expect(b['etaMin'], 30);
    expect(t.widgetList<ActionIcon>(find.byType(ActionIcon)).where((f) => f.onTap == null).length, greaterThanOrEqualTo(1));   // البطاقة المنتهية معطّلة
    await closeApp(t);
  });

  testWidgets('العرض: صاحب السيارة يرى الكشف المجاني أكبر زر وفوق سعره، ويرسل free', (t) async {
    await workerApp(t, w: worker(), open: [{...openReq(), 'services': svc, 'quote': 190, 'canFree': true}]);
    server.json('POST', '/api/worker/requests/q9/offer', {'ok': true});
    await openOffer(t);
    final free = find.byKey(const Key('offer_free')), paid = find.byKey(const Key('offer_quote'));
    expect(t.getTopLeft(free).dy < t.getTopLeft(paid).dy, true);
    expect(t.getSize(free).height > t.getSize(paid).height, true);
    await t.tap(find.byKey(const Key('eta_10')));
    await t.tap(free);
    await settle(t);
    expect(server.where('POST', '/api/worker/requests/q9/offer').single.$3, {'free': true, 'etaMin': 10});
    await closeApp(t);
  });

  testWidgets('العرض: «أضف سيارتك» ينقل إلى «ملفي» ولا يرسل عرضاً', (t) async {
    await workerApp(t, w: worker(), open: [openReq()]);
    await openOffer(t);
    await t.tap(find.byKey(const Key('offer_add_car')));
    await settle(t, 6);
    expect(workerTab.value, 3);
    expect(server.where('POST', '/api/worker/requests/q9/offer'), isEmpty);
    await closeApp(t);
  });

  testWidgets('العرض: السعر لا يُرسل بلمسة، يُختار ثم يُرسل', (t) async {
    await workerApp(t, w: worker(), open: [openReq()]);
    server.json('POST', '/api/worker/requests/q9/offer', {'ok': true});
    await openOffer(t);
    await t.tap(find.widgetWithText(ChoiceChip, '150 ريال'));
    await settle(t);
    expect(server.where('POST', '/api/worker/requests/q9/offer'), isEmpty);
    await t.tap(find.byKey(const Key('offer_send_price')));
    await settle(t);
    expect(server.where('POST', '/api/worker/requests/q9/offer').single.$3, {'etaMin': 15, 'price': 150});
    await closeApp(t);
  });

  testWidgets('العرض: رفض الخادم (مثل غير موثّق) يظهر برسالته', (t) async {
    await workerApp(t, w: worker(), open: [openReq()]);
    server.json('POST', '/api/worker/requests/q9/offer', {'error': 'لا يمكن تقديم عرض'}, status: 400);
    await openOffer(t);
    await t.tap(find.widgetWithText(ChoiceChip, '50 ريال'));
    await settle(t);
    await t.tap(find.byKey(const Key('offer_send_price')));
    await settle(t);
    expect(text('لا يمكن تقديم عرض'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('المؤسسة: مهمة في الرئيسية لمن لا مؤسسة له، تُحفظ من ورقة', (t) async {
    await workerApp(t, w: {...worker(online: true), 'estName': null});
    server.json('POST', '/api/worker/est', {'worker': worker()});
    await settle(t, 6);
    await t.ensureVisible(find.byKey(const Key('est_task')));
    await t.tap(find.byKey(const Key('est_task')));
    await settle(t, 4);
    await t.enterText(find.byKey(const Key('est_name')), 'مؤسسة النخيل');
    await t.enterText(find.byKey(const Key('est_phone')), '0555040404');
    await t.tap(find.byKey(const Key('est_save')));
    await settle(t, 6);
    expect(server.where('POST', '/api/worker/est').single.$3, {'name': 'مؤسسة النخيل', 'phone': '0555040404'});
    await closeApp(t);
  });

  testWidgets('المؤسسة: بعد إضافتها تظهر بطاقة متابعتها في لوحة الفني (المرحلة، الرابط، الفيديو، الاتصال)', (t) async {
    final shared = <String>[];
    await workerApp(t, w: {...worker(online: true), 'estName': 'مؤسسة النخيل'});
    Native.shareFileFn = (asset, text, phone) async { shared.add('$asset|$phone'); return true; };
    server.json('GET', '/api/worker/est', {'reasons': ['لم يرد'], 'item': {'id': 'e1', 'name': 'مؤسسة النخيل', 'phone': '966555040404', 'state': 'sent', 'inviteId': 'e1', 'wa': 'https://wa.me/966555040404?text=x', 'stage': 'sent', 'since': 1, 'reason': null, 'next': null, 'log': [], 'candidates': []}});
    server.json('POST', '/api/worker/est/sent', {'ok': true});
    await session.refresh();
    await settle(t, 8);
    await t.ensureVisible(find.byKey(const Key('est_card_title')));
    expect(find.byKey(const Key('est_card_title')), findsOneWidget);
    expect(find.byKey(const Key('bar_e1')), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('next_e1')));
    await t.tap(find.byKey(const Key('next_e1')));
    await settle(t, 6);
    expect(launched.last, startsWith('https://wa.me/966555040404'));
    await yesSent(t);
    expect(server.where('POST', '/api/worker/est/sent'), isNotEmpty);
    await openMore(t, 'e1');
    await t.ensureVisible(find.byKey(const Key('vid_e1')));
    await openMore(t, 'e1');
    await t.tap(find.byKey(const Key('vid_e1')));
    await settle(t, 6);
    expect(shared, ['v/guide-est.mp4|966555040404']);
    await closeApp(t);
  });

  testWidgets('الكاشير: تبويب الأسعار يعرض خدمات حرفتي بأسعار، و± يحفظ بخطوة 5، ولا زر سيارة هنا (السيارة في «ملفي» باعتماد الإدارة)', (t) async {
    await workerApp(t, w: {...worker(), 'prices': {'plumbing_check': 70}, 'hasCar': false}, open: []);
    server.json('POST', '/api/worker/prices', {'worker': worker()});
    await t.tap(find.byKey(const Key('nav_menu')));
    await settle(t, 6);
    expect(text('فحص'), findsWidgets);
    expect(text('70'), findsOneWidget);                            // سعري المحفوظ لا الافتراضي 50
    await t.tap(find.byIcon(Icons.add_circle).first);
    await settle(t, 2);
    expect(text('75'), findsOneWidget);
    expect(server.where('POST', '/api/worker/prices').last.$3, {'prices': {'plumbing_check': 75}});
    expect(find.textContaining('لدي سيارة'), findsNothing);
    await t.tap(find.byKey(const Key('svc_plumbing_check')));                 // النقر على البلاطة يوقف الخدمة
    await settle(t, 2);
    expect(server.where('POST', '/api/worker/prices').last.$3, {'disabled': ['plumbing_check']});
    expect(text('موقوفة'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('غير موثّق: «قيد التوثيق» ولا يمكنه تفعيل الاتصال', (t) async {
    await workerApp(t, w: worker(verified: false));
    expect(text('قيد التوثيق'), findsWidgets);
    await t.tap(find.text('متصل'));
    await settle(t);
    expect(server.where('POST', '/api/worker/online'), isEmpty);
    expect(text('حسابك بانتظار موافقة الإدارة'), findsOneWidget);   // نافذة صريحة لا صمت
    await closeApp(t);
  });

  testWidgets('الاتصال بلا إذن موقع: رسالة صادقة ولا نداء للخادم', (t) async {
    await workerApp(t, w: worker(verified: true, online: false));
    await t.tap(find.text('متصل'));
    await settle(t);
    expect(text('فعّل الموقع لتظهر للعملاء القريبين'), findsOneWidget);
    expect(server.where('POST', '/api/worker/online').where((c) => c.$3.containsKey('online')), isEmpty);
    await closeApp(t);
  });

  testWidgets('رفض الخادم للاتصال: نافذة إرشادية بهوية معلم بزر يفتح الملف، لا رسالة ضائعة', (t) async {
    await workerApp(t, w: worker(verified: true, online: false), location: const LatLng(21.55, 39.18));
    server.json('POST', '/api/worker/online', {'error': 'أوقف مشرفك حسابك مؤقتاً. تواصل معه'}, status: 403);
    await t.tap(find.text('متصل'));
    await settle(t);
    expect(find.byKey(const Key('busy_dialog')), findsNothing);   // نافذة الانتظار أُغلقت قبل الإرشاد
    expect(find.byKey(const Key('guide_dialog')), findsOneWidget);
    expect(text('الحساب موقوف مؤقتاً'), findsOneWidget);
    expect(text('أوقف مشرفك حسابك مؤقتاً. تواصل معه'), findsOneWidget);
    expect(find.byKey(const Key('guide_action')), findsNothing);   // لا إجراء لهذه الحالة
    await t.tap(find.byKey(const Key('guide_close')));
    await settle(t);
    expect(find.byKey(const Key('guide_dialog')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الاتصال بإذن الموقع: يرسل online=true مع الإحداثيات', (t) async {
    await workerApp(t, w: worker(verified: true, online: false), location: const LatLng(21.55, 39.18));
    await t.tap(find.text('متصل'));
    await settle(t);
    final b = server.where('POST', '/api/worker/online').where((c) => c.$3['online'] == true).first.$3;
    expect(find.byKey(const Key('busy_dialog')), findsNothing);   // وانتهى الانتظار بنجاح
    expect(b['lat'], 21.55);
    expect(b['lng'], 39.18);
    await closeApp(t);
  });

  testWidgets('مهامي: فتح التطبيق وفي يد الفني مهمة جارية يعرضها مباشرة دون الضغط على «مهامي»', (t) async {
    await workerApp(t, w: worker(), assigned: [job()]);
    expect(text('تغيير خلاط'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('مهامي: زر التقدّم يرسل الحالة التالية بالترتيب، وزر الاتصال يفتح tel', (t) async {
    await workerApp(t, w: worker(), assigned: [job()]);
    await t.tap(find.text('مهامي'));
    await settle(t);
    expect(text('تغيير خلاط'), findsOneWidget);
    server.json('POST', '/api/worker/requests/q7/status', {'status': 'enroute'});
    await t.tap(find.widgetWithText(FilledButton, 'أنا في الطريق'));
    await settle(t);
    expect(server.where('POST', '/api/worker/requests/q7/status').single.$3['status'], 'enroute');
    await t.tap(find.byIcon(Icons.call));
    await settle(t);
    expect(launched.single, 'tel:+966507000001');
    await closeApp(t);
  });

  testWidgets('مهامي: بعد الانتهاء لا زر تقدّم بل «بانتظار تقييم العميل»', (t) async {
    await workerApp(t, w: worker(), assigned: [job(status: 'done')]);
    await t.tap(find.text('مهامي'));
    await settle(t);
    expect(text('بانتظار تقييم العميل'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'انتهيت من الخدمة'), findsNothing);
    await closeApp(t);
  });

  testWidgets('مهامي: بلا مهام رسالة توضيحية، وفشل الاتصال/الخرائط لا يكسر الشاشة', (t) async {
    await workerApp(t, w: worker(), assigned: []);
    await t.tap(find.text('مهامي'));
    await settle(t);
    expect(text('لا مهام حالياً'), findsOneWidget);
    await closeApp(t);
    await setupApp(t, user: me(role: 'worker', worker: worker()), workerMode: true, launcherWorks: false);
    server.json('GET', '/api/me', me(role: 'worker', worker: worker()));
    server.json('GET', '/api/worker/requests', {'assigned': [job()], 'open': [], 'today': {'jobs': 0, 'earned': 0}, 'hot': []});
    await openApp(t);
    await t.tap(find.text('مهامي'));
    await settle(t);
    await t.tap(find.byIcon(Icons.navigation_outlined));
    await settle(t);
    expect(text('تعذّر فتح الخرائط'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('لا طلبات قريبة: رسالة بحسب حالة الاتصال', (t) async {
    await workerApp(t, w: worker(online: false));
    expect(text('أنت غير متصل'), findsOneWidget);
    expect(find.byKey(const Key('empty_go_online')), findsOneWidget);   // زر «اتصل الآن» بدل نص طويل
    await closeApp(t);
    await workerApp(t, w: worker(online: true));
    expect(text('لا طلبات قريبة الآن'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('حسابي يطلب صورة شخصية حتى تُرفع، ورابط الصفحة الشخصية ظاهر، وليسا على الرئيسية', (t) async {
    await workerApp(t, w: worker());
    expect(text('أضف صورتك الشخصية'), findsNothing);
    expect(text('صفحتي الشخصية'), findsNothing);
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t, 4);
    expect(text('أضف صورتك الشخصية'), findsOneWidget);
    expect(text('https://moallem.wardyat.net/w/walid'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('تبديل الدور: من «حسابي» فقط، والضغط على الاسم في الأعلى يفتحه', (t) async {
    await workerApp(t, w: worker());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    expect(find.text('عميل'), findsNothing);                       // لا مبدّل أدوار على الخريطة
    await t.tap(find.byKey(const Key('open_account')));             // الاسم في الأعلى يفتح «حسابي»
    await settle(t);
    expect(find.text('عميل'), findsNothing);                        // لا تبديل أدوار في حسابي
    await closeApp(t);
  });
}


void accountTests() {
  testWidgets('حسابي للفني: يعرض الاسم ويفتح تعديل الملف، ويرجع للوحة', (t) async {
    await workerApp(t, w: worker());
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t);
    expect(find.text('حسابي'), findsWidgets);
    expect(find.byKey(const Key('role_switch')), findsNothing);
    expect(find.byKey(const Key('nav_earnings')), findsOneWidget);   // شريط الفني ظاهر في «حسابي»
    await t.tap(find.byKey(const Key('edit_worker')));
    await settle(t);
    expect(find.text('تعديل ملفي'), findsWidgets);
    await closeApp(t);
  });
}


void sponsorTests() {
  testWidgets('الكفيل: فني بلا كفيل يرى تنبيه «أكمل بيانات المحل» الذي يفتح الملف بحقوله', (t) async {
    await workerApp(t, w: {...worker(online: false), 'needsSponsor': true, 'sponsorName': null}, open: []);
    await settle(t, 6);
    expect(find.byKey(const Key('sponsor_banner')), findsOneWidget);
    await t.tap(find.byKey(const Key('sponsor_banner')));
    await settle(t, 4);
    expect(find.byKey(const Key('sponsor_name')), findsOneWidget);
    expect(find.byKey(const Key('sponsor_phone')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الكفيل: فني مرتبط بكفيل لا يرى التنبيه ولا حقول الكفيل، ويرى اسمه في التعديل', (t) async {
    await workerApp(t, w: {...worker(online: true), 'needsSponsor': false, 'sponsorName': 'محل النور', 'sponsorLinked': true}, open: []);
    await settle(t, 6);
    expect(find.byKey(const Key('sponsor_banner')), findsNothing);
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t, 4);
    await t.ensureVisible(find.byKey(const Key('edit_worker')));
    await t.tap(find.byKey(const Key('edit_worker')));
    await settle(t, 4);
    expect(find.byKey(const Key('sponsor_name')), findsNothing);
    expect(text('المحل: محل النور'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('المستحقات: يرى الفني ما عليه للمنصة والمحل بعد الطلبات المدفوعة كاشاً', (t) async {
    await workerApp(t, w: {...worker(online: true), 'commissionDue': 20}, open: []);
    await settle(t, 6);
    expect(find.byKey(const Key('commission_due')), findsOneWidget);
    expect(text('مستحق عليك: 20 ريال'), findsOneWidget);
    await closeApp(t);
  });
}


void arrivalTests() {
  testWidgets('وصلت: يُرسل موقع الفني الحالي ليتحقق الخادم، ورفض بعيد يظهر رسالته', (t) async {
    await workerApp(t, w: worker(), assigned: [job(status: 'enroute')], location: const LatLng(21.5501, 39.1801));
    await t.tap(find.text('مهامي'));
    await settle(t);
    server.json('POST', '/api/worker/requests/q7/status', {'error': 'لم تصل بعد، أنت على بعد 900 م من العميل'}, status: 400);
    await t.tap(find.byKey(const Key('advance_q7')));
    await settle(t, 4);
    final b = server.where('POST', '/api/worker/requests/q7/status').single.$3;
    expect(b['status'], 'arrived');
    expect(b['lat'], 21.5501);
    expect(b['lng'], 39.1801);
    expect(text('لم تصل بعد، أنت على بعد 900 م من العميل'), findsOneWidget);
    await closeApp(t);
  });
}


void shellTests() {
  testWidgets('هيكل الفني: شريط سفلي بنص عربي، «الأرباح» تعرض الأرقام والمستحق وحدّ التوقف', (t) async {
    await workerApp(t, w: {...worker(), 'commissionDue': 20, 'duesLimit': 50, 'jobs': 7}, today: {'jobs': 2, 'earned': 260});
    expect(find.text('الرئيسية'), findsOneWidget);
    expect(find.text('الأرباح'), findsOneWidget);
    expect(find.byKey(const Key('open_account')), findsWidgets);
    server.json('GET', '/api/me', me(role: 'worker', worker: {...worker(), 'commissionDue': 20, 'duesLimit': 50, 'jobs': 7}));
    await t.tap(find.byKey(const Key('nav_earnings')));
    await settle(t, 6);
    expect(text('260 ريال'), findsOneWidget);
    expect(text('20 ريال'), findsOneWidget);
    expect(find.byKey(const Key('dues_note')), findsOneWidget);
    await closeApp(t);
  });
}


void financeTests() {
  Map<String, dynamic> stmt({num pending = 0}) => {
        'totals': {'orders': 2, 'collected': 260, 'earned': 240, 'due': 20, 'paid': 0, 'pending': pending},
        'items': [
          {'requestId': 'r2', 'at': DateTime.now().millisecondsSinceEpoch, 'craft': 'plumbing', 'collected': 130, 'platform': 5, 'sponsor': 5, 'due': 10, 'status': 'due'},
          {'requestId': 'r1', 'at': DateTime.now().millisecondsSinceEpoch - 86400000, 'craft': 'plumbing', 'collected': 130, 'platform': 5, 'sponsor': 5, 'due': 10, 'status': 'paid'},
        ],
        'payments': [],
      };

  testWidgets('الفاتورة الشهرية والاعتراض على عمولة طلب بسبب جاهز (2026-12-10)', (t) async {
    await workerApp(t, w: {...worker(), 'commissionDue': 20}, today: {'jobs': 1, 'earned': 130});
    server.json('GET', '/api/me', me(role: 'worker', worker: {...worker(), 'commissionDue': 20}));
    final s0 = stmt();
    final its = (s0['items'] as List).cast<Map<String, dynamic>>();
    s0['items'] = <Map<String, dynamic>>[{...its[0], 'id': 'c2', 'canDispute': true}, its[1]];
    server.json('GET', '/api/worker/statement', {...s0, 'credit': 3, 'invoices': [{'period': '2026-11', 'label': 'نوفمبر 2026', 'no': 'F-AB12-202611', 'orders': 2, 'total': 20, 'paid': 10, 'due': 10, 'disputed': 0, 'status': 'due'}]});
    server.json('POST', '/api/worker/commissions/c2/dispute', {...s0, 'invoices': []});
    await t.tap(find.byKey(const Key('nav_earnings')));
    await settle(t, 6);
    expect(find.byKey(const Key('inv_2026-11')), findsOneWidget);
    expect(find.text('فاتورة نوفمبر 2026 · F-AB12-202611'), findsOneWidget);
    expect(find.byKey(const Key('stmt_credit')), findsOneWidget);
    expect(find.text('صافي ما بقي لك بعد العمولة'), findsOneWidget, reason: 'الأرباح تعني ما يبقى معه');
    await t.ensureVisible(find.byKey(const Key('dispute_r2')));
    await t.tap(find.byKey(const Key('dispute_r2')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('dsp_not_paid')));
    await settle(t, 4);
    expect(server.where('POST', '/api/worker/commissions/c2/dispute').single.$3['reason'], 'not_paid');
    await closeApp(t);
  });

  testWidgets('كشف الحساب: كل طلب بمبلغه وما عليه (منصة + المحل) وحالته، و«سدّدت» يسجّل الحوالة بمرجعها', (t) async {
    await workerApp(t, w: {...worker(), 'commissionDue': 20, 'duesLimit': 50}, today: {'jobs': 1, 'earned': 130});
    server.json('GET', '/api/me', me(role: 'worker', worker: {...worker(), 'commissionDue': 20, 'duesLimit': 50}));
    server.json('GET', '/api/worker/statement', stmt());
    server.json('POST', '/api/worker/payments', {'ok': true});
    await t.tap(find.byKey(const Key('nav_earnings')));
    await settle(t, 6);
    expect(find.byKey(const Key('stmt_r2')), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('stmt_r2')), matching: find.text('مستحق')), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('stmt_r1')), matching: find.text('مسدَّد')), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('pay_btn')));
    await t.tap(find.byKey(const Key('pay_btn')));
    await settle(t, 3);
    await t.enterText(find.byKey(const Key('pay_ref')), 'SARIE-889');
    await t.tap(find.byKey(const Key('pay_send')));
    await settle(t, 5);
    expect(server.where('POST', '/api/worker/payments').single.$3, {'amount': 20.0, 'ref': 'SARIE-889'});
    // «ارفع الإيصال» يرسل الصورة وحدها بلا مرجع
    pickReceipt = () async => 'data:image/jpeg;base64,AAAA';
    await t.ensureVisible(find.byKey(const Key('pay_btn')));
    await t.tap(find.byKey(const Key('pay_btn')));
    await settle(t, 3);
    await t.enterText(find.byKey(const Key('pay_amount')), '20');
    await t.tap(find.byKey(const Key('pay_image')));
    await settle(t, 5);
    expect(server.where('POST', '/api/worker/payments').last.$3, {'amount': 20.0, 'image': 'data:image/jpeg;base64,AAAA'});
    await closeApp(t);
  });

  testWidgets('كشف الحساب: حوالة معلّقة تظهر «بانتظار تأكيد الإدارة»، وبلا طلبات تظهر رسالة فارغة', (t) async {
    await workerApp(t, w: {...worker(), 'commissionDue': 0, 'duesLimit': 50});
    server.json('GET', '/api/worker/statement', {'totals': {'pending': 10}, 'items': [], 'payments': []});
    await t.tap(find.byKey(const Key('nav_earnings')));
    await settle(t, 6);
    expect(find.byKey(const Key('pay_pending')), findsOneWidget);
    expect(find.byKey(const Key('stmt_empty')), findsOneWidget);
    await closeApp(t);
  });
}


void idCodeTests() {
  testWidgets('وصلت: رفض الموقع يفتح نافذة رمز الوصول، فيرسل code ويتقدّم', (t) async {
    await workerApp(t, w: worker(), assigned: [job(status: 'enroute')], location: const LatLng(21.5501, 39.1801));
    await t.tap(find.text('مهامي'));
    await settle(t);
    server.on('POST', '/api/worker/requests/q7/status', (req) {
      final b = jsonDecode(req.body) as Map;
      return b['code'] == '4821' ? (200, {...job(status: 'arrived'), 'id': 'q7'}) : (400, {'error': 'لم تصل بعد، أنت على بعد 900 م من العميل. إن كان الموقع غير دقيق اطلب من العميل رمز الوصول'});
    });
    await t.tap(find.byKey(const Key('advance_q7')));
    await settle(t, 4);
    expect(text('أدخل رمز الوصول'), findsOneWidget);
    await t.enterText(find.byKey(const Key('arrival_code_input')), '4821');
    await t.tap(find.byKey(const Key('arrival_code_send')));
    await settle(t, 5);
    final calls = server.where('POST', '/api/worker/requests/q7/status');
    expect(calls.length, 2);
    expect(calls.last.$3['code'], '4821');
    await closeApp(t);
  });

  testWidgets('هويتي: «وثّق هويتك» تظهر في حسابي، وحالة قيد المراجعة والاعتماد بنصوصها', (t) async {
    await workerApp(t, w: {...worker(), 'idStatus': 'none'});
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t, 4);
    expect(text('وثّق هويتك'), findsOneWidget);
    await closeApp(t);
    await workerApp(t, w: {...worker(), 'idStatus': 'pending'});
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t, 4);
    expect(text('هويتك قيد المراجعة'), findsOneWidget);
    await closeApp(t);
    await workerApp(t, w: {...worker(), 'idStatus': 'rejected', 'idNote': 'غير واضحة'});
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t, 4);
    expect(text('هويتك تحتاج إعادة رفع'), findsOneWidget);
    expect(text('غير واضحة'), findsOneWidget);
    await closeApp(t);
  });
}


void workerReportTests() {
  testWidgets('بلاغ الفني: زر العلم على المهمة يرسل الفئة والنص إلى الإدارة', (t) async {
    await workerApp(t, w: worker(), assigned: [job(status: 'working')]);
    await t.tap(find.text('مهامي'));
    await settle(t);
    server.json('POST', '/api/worker/requests/q7/report', {'ok': true, 'ticketId': 't9'});
    await t.tap(find.byKey(const Key('report_q7')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('wcat_unsafe')));
    await t.enterText(find.byKey(const Key('wreport_text')), 'الموقع غير آمن');
    await t.tap(find.byKey(const Key('wreport_send')));
    await settle(t, 4);
    expect(server.where('POST', '/api/worker/requests/q7/report').single.$3, {'category': 'unsafe', 'text': 'الموقع غير آمن'});
    expect(text('وصل بلاغك للإدارة'), findsOneWidget);
    await closeApp(t);
  });
}
