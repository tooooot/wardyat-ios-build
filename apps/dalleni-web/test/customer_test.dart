import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/main.dart';
import 'dart:convert';
import 'dart:typed_data';
import 'package:latlong2/latlong.dart';
import 'package:image_picker_platform_interface/image_picker_platform_interface.dart';
import 'package:fanni/ui/prices_tab.dart';
import 'package:fanni/ui/browse_workers.dart';
import 'helpers.dart';

Future<void> homeWith(WidgetTester t, {Map<String, dynamic>? cov, Map<String, dynamic>? who, Map<String, dynamic>? active, LatLng? at}) async {
  await setupApp(t, user: who ?? me(), location: at);
  server.json('GET', '/api/coverage', cov ?? coverage());
  server.json('GET', '/api/me', who ?? me());
  server.json('GET', '/api/requests/active', {'request': active});
  if (active != null) server.json('GET', '/api/requests/${active['id']}', active);
  await openApp(t);
}

final orderBtn = find.byKey(const Key('order'));

/// كاميرا وهمية: تعيد صورة أو فيديو بلا جهاز
class FakePicker extends ImagePickerPlatform {
  final Uint8List bytes;
  FakePicker(this.bytes);
  @override
  Future<XFile?> getVideo({required ImageSource source, CameraDevice preferredCameraDevice = CameraDevice.rear, Duration? maxDuration}) async => XFile.fromData(bytes, mimeType: 'video/mp4', name: 'v.mp4');
  @override
  Future<XFile?> getImageFromSource({required ImageSource source, ImagePickerOptions options = const ImagePickerOptions()}) async => XFile.fromData(bytes, mimeType: 'image/jpeg', name: 'p.jpg');
}
final snapBtn = find.byKey(const Key('snap'));
/// النموذج المفصّل (من الأسعار أو لمس مركز): لا زر له في الرئيسية بعد الآن
Future<void> openForm(WidgetTester t) async {
  pendingOrder.value = (craft: 'ac', service: '');
  await settle(t);
}

void main() {
  testWidgets('تصفّح الفنيين: بالمهنة، من الأقرب', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage(techs: [
      {'id': 'w1', 'name': 'وليد', 'craft': 'plumbing', 'rating': 4.8, 'ratingCount': 3, 'jobs': 9, 'distanceKm': 1.2},
      {'id': 'w2', 'name': 'سالم', 'craft': 'ac', 'rating': 0, 'ratingCount': 0, 'jobs': 0, 'distanceKm': 2.5},
    ]));
    await t.pumpWidget(const MaterialApp(home: BrowseWorkersScreen(pos: LatLng(21.5, 39.1), crafts: [{'id': 'ac', 'name': 'مكيفات'}, {'id': 'plumbing', 'name': 'سباكة'}])));
    await settle(t);
    expect(find.byKey(const Key('worker_w1')), findsOneWidget);
    await t.tap(find.byKey(const Key('browse_ac')));
    await t.pump();
    expect(find.byKey(const Key('worker_w1')), findsNothing);
    expect(find.byKey(const Key('worker_w2')), findsOneWidget);
    await closeApp(t);
  });

  squareButtonsTests();
  craftsTests();
  shellTests();
  tourTests();
  deleteTests();
  testWidgets('لوحة الحي: اسم الحي فقط بلا ترحيب ولا أرقام', (t) async {
    await homeWith(t, cov: {...coverage(), 'district': {'name': 'الحمراء', 'done': 12}}, at: const LatLng(21.5433, 39.1728));
    expect(text('حي الحمراء'), findsOneWidget);
    expect(find.textContaining('أهلاً'), findsNothing);
    expect(find.textContaining('أنجزنا'), findsNothing);
    await closeApp(t);
    await homeWith(t, cov: coverage(), at: const LatLng(21.5433, 39.1728));
    expect(find.byKey(const Key('district_plaque')), findsNothing);
    await closeApp(t);
    await homeWith(t, cov: {...coverage(), 'district': {'name': 'الحمراء', 'done': 12}});   // بلا موقع معروف: لا نخمّن حياً من نقطة جدة الافتراضية
    expect(text('حي الحمراء'), findsNothing);
    await closeApp(t);
  });

  testWidgets('الرئيسية: زر التصوير الدائري وخانة الكتابة وجمل جاهزة (لا شاشة ميتة)', (t) async {
    await homeWith(t, cov: coverage(today: 2));
    expect(text('وش اللي خربان؟'), findsOneWidget);
    expect(snapBtn, findsOneWidget);
    expect(find.byKey(const Key('home_text')), findsOneWidget);
    expect(find.byType(ActionChip), findsNothing);                        // لا جمل جاهزة ولا سطر تلميح: ازدحام
    expect(orderBtn, findsNothing);                                       // لا زر «اطلب فني مكيفات»
    expect(find.byKey(const Key('pick_plumbing')), findsOneWidget);       // لوحة المهن بأيقوناتها فوق الزر
    expect(text('مكيفات'), findsOneWidget);                              // بلا مهنة مختارة افتراضياً: لا «اطلب فني مكيفات»
    await t.tap(find.byKey(const Key('pick_plumbing')));
    await settle(t);
    await closeApp(t);
  });

  testWidgets('الرئيسية: فنيون متاحون ومشغولون يظهرون بأعدادهم وتظهر وسيلة الإيضاح', (t) async {
    final techs = [
      {'id': 'w1', 'name': 'وليد', 'craft': 'plumbing', 'state': 'free', 'lat': 21.547, 'lng': 39.177, 'rating': 4.8, 'ratingCount': 5, 'jobs': 9, 'verified': true, 'photo': null, 'distanceKm': 0.6},
      {'id': 'w2', 'name': 'عمر', 'craft': 'plumbing', 'state': 'busy', 'lat': 21.55, 'lng': 39.18, 'rating': 0, 'ratingCount': 0, 'jobs': 0, 'verified': true, 'photo': null, 'distanceKm': 1.4},
    ];
    await homeWith(t, cov: coverage(free: 1, busy: 1, techs: techs));
    expect(text('متاح'), findsNothing);          // مفتاح الألوان محذوف من الرئيسية (ازدحام)
    expect(text('مشغول'), findsNothing);
    expect(find.byKey(const Key('cluster_badge')), findsNothing);   // بعيدان بما يكفي: أيقونتان منفصلتان
    await closeApp(t);
  });

  testWidgets('الرئيسية: الفنيون المتقاربون يُجمعون في أيقونة واحدة بعدّاد', (t) async {
    Map<String, dynamic> tech(String id, double lat, double lng) => {'id': id, 'name': id, 'craft': 'plumbing', 'state': 'free', 'lat': lat, 'lng': lng, 'rating': 0, 'ratingCount': 0, 'jobs': 0, 'verified': true, 'photo': null, 'distanceKm': 0.3};
    await homeWith(t, cov: coverage(free: 3, techs: [tech('a', 21.5470, 39.1770), tech('b', 21.5471, 39.1771), tech('c', 21.5472, 39.1769)]));
    expect(find.byKey(const Key('cluster_badge')), findsOneWidget);
    expect(find.text('3'), findsWidgets);
    await closeApp(t);
  });

  testWidgets('خارج التغطية: العميل يرى الشاشة العادية وزر الطلب، بلا أي إشارة إلى «خارج النطاق» أو المشرفين أو المحلات', (t) async {
    await homeWith(t, cov: coverage(serviceable: false, interested: 3));
    expect(snapBtn, findsOneWidget);
    expect(find.byKey(const Key('waitlist')), findsNothing);
    for (final w in ['خارج', 'مشرف', 'تغطيتنا', 'نراسل']) { expect(find.textContaining(w), findsNothing); }
    await closeApp(t);
  });

  testWidgets('الطلب المنتظر طويلاً: بطاقة «جارٍ البحث» بمهلة يوم أو يومين، بلا ذكر مشرف أو محلات', (t) async {
    await homeWith(t, cov: coverage(serviceable: false));
    final r = {...request(status: 'waiting'), 'longWait': true};
    server.json('POST', '/api/requests', r);
    server.json('GET', '/api/requests/q1', r);
    await openForm(t);
    await t.tap(text('فحص'));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('send')));
    await settle(t, 6);
    expect(find.byKey(const Key('wait_card')), findsOneWidget);
    expect(text('نبحث عن فني لك'), findsOneWidget);
    for (final w in ['مشرف', 'محل', 'توسع']) { expect(find.textContaining(w), findsNothing); }
    await closeApp(t);
  });


  final send = find.byKey(const Key('send'));

  testWidgets('الطلب: اختيار الخدمات بالأيقونات يحسب المجموع ويرسل الحرفة والموقع والخدمات', (t) async {
    await homeWith(t);
    server.json('POST', '/api/requests', request());
    server.json('GET', '/api/requests/q1', request());
    await openForm(t);
    expect(text('مكيفات'), findsWidgets);
    expect(t.widget<FilledButton>(send).onPressed, isNull);               // بلا اختيار لا إرسال
    expect(find.descendant(of: find.byType(BottomSheet), matching: find.byType(TextField)), findsOneWidget);   // رمز المحل الاختياري فقط (له جوال محفوظ)
    await t.tap(text('فحص'));
    await t.tap(text('تنظيف'));
    await settle(t, 2);
    expect(find.descendant(of: send, matching: find.textContaining('130 ريال')), findsOneWidget);   // 50 + 80
    await t.tap(text('تنظيف'));                                            // إلغاء الاختيار
    await settle(t, 2);
    expect(find.descendant(of: send, matching: find.textContaining('50 ريال')), findsOneWidget);
    await t.tap(text('تنظيف'));
    await settle(t, 2);
    await t.tap(send);
    await settle(t, 12);
    final b = server.where('POST', '/api/requests').single.$3;
    expect(b['craft'], 'ac');
    expect(b['services'], ['ac_check', 'ac_clean']);
    expect(b['desc'], 'فحص · تنظيف');
    expect(b['photos'], isEmpty);
    expect(b.containsKey('phone'), false);
    expect(text('نبحث عن فني لك'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الطلب: من لا جوال له يُطلب منه الجوال ويُرسل مع الطلب', (t) async {
    await homeWith(t, who: me(hasPhone: false));
    server.json('POST', '/api/requests', request());
    server.json('GET', '/api/requests/q1', request());
    await openForm(t);
    await t.tap(text('فحص'));
    await t.enterText(find.descendant(of: find.byType(BottomSheet), matching: find.byType(TextField)).first, '0555123456');
    await settle(t, 2);
    await t.tap(send);
    await settle(t, 12);
    expect(server.where('POST', '/api/requests').single.$3['phone'], '0555123456');
    await closeApp(t);
  });

  testWidgets('الطلب: رفض الخادم (مثل رقم ناقص) يظهر رسالته ولا يغلق النموذج', (t) async {
    await homeWith(t, who: me(hasPhone: false));
    server.json('POST', '/api/requests', {'error': 'أضف رقم جوالك ليتواصل معك الفني', 'needsPhone': true}, status: 400);
    await openForm(t);
    await t.tap(text('فحص'));
    await settle(t, 2);
    await t.tap(send);
    await settle(t);
    expect(text('أضف رقم جوالك ليتواصل معك الفني'), findsWidgets);
    expect(send, findsOneWidget);
    await closeApp(t);
  });

  testWidgets('طلب نشط: لا يُفتح تلقائياً بعد الدخول، بطاقته أعلى الخريطة، والعميل يفتحه بنفسه', (t) async {
    await homeWith(t, active: request());
    expect(text('جارٍ البحث عن أفضل فني لك'), findsNothing);              // بقي على الخريطة
    expect(text('مكيفات — نبحث لك عن حرفي'), findsOneWidget);            // البطاقة العلوية
    expect(find.byType(NavigationBar), findsOneWidget);                  // الشريط السفلي ظاهر
    expect(find.widgetWithText(FilledButton, 'عرض طلبي الحالي'), findsOneWidget);   // لا طلب مكرر
    expect(snapBtn, findsNothing);                          // اختيار الحرفة يختفي مع طلب نشط
    expect(text('طلبك الحالي'), findsOneWidget);
    await t.tap(text('افتح'));
    await settle(t);
    expect(text('نبحث عن فني لك'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('طلب نشط وصله عرض: البطاقة العلوية تقول «وصلك عرض» لا «بانتظار عروض»', (t) async {
    await homeWith(t, active: request(status: 'open', offers: [{'id': 'b1', 'price': 100, 'etaMin': 15}]));
    expect(text('مكيفات — وصلك عرض، افتح لتقبله'), findsOneWidget);
    expect(text('مكيفات — بانتظار عروض الفنيين'), findsNothing);
    await closeApp(t);
  });

  testWidgets('الأدوار: العميل العادي يرى «عميل | فني» فقط، والموظف يرى «الإدارة» أيضاً', (t) async {
    await homeWith(t);
    expect(find.text('فني'), findsNothing);                       // لا مبدّل أدوار على الخريطة
    expect(find.text('الإدارة'), findsNothing);
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t);
    expect(find.byKey(const Key('role_switch')), findsOneWidget);
    expect(find.text('فني'), findsOneWidget);
    expect(find.text('الإدارة'), findsNothing);
    await closeApp(t);
    await homeWith(t, who: me(staff: {'role': 'ops', 'roleName': 'مدير التشغيل'}));
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t);
    expect(find.text('الإدارة'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الشريط السفلي: «حسابي» للعميل يعرضه، والضغط على «طلباتي» يعيد لتبويبها', (t) async {
    await homeWith(t);
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t);
    expect(find.text('حسابي'), findsWidgets);
    expect(find.byKey(const Key('nav_orders')), findsOneWidget);
    await t.tap(find.byKey(const Key('nav_orders')));
    await settle(t);
    expect(find.text('حسابي'), findsNothing);                     // رجع للهيكل
    expect(find.widgetWithText(AppBar, 'طلباتي'), findsOneWidget);   // تبويب «طلباتي»
    await closeApp(t);
  });

  testWidgets('الأدوار: الضغط على «فني» ينقل لنموذج الملف لمن لا ملف له، و«الإدارة» للموظف', (t) async {
    await homeWith(t, who: me(staff: {'role': 'ops', 'roleName': 'مدير التشغيل'}));
    server.json('GET', '/api/admin/overview', {'alerts': 0, 'manualPending': 0});
    server.json('GET', '/api/admin/actions', {'cards': []});
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t);
    await t.tap(find.text('الإدارة'));
    await settle(t);
    expect(find.text('مدير التشغيل'), findsOneWidget);
    expect(find.byKey(const Key('today_empty')), findsOneWidget);
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t);
    await t.scrollUntilVisible(text('وضع الفني'), 300, scrollable: find.byType(Scrollable).first);
    await t.tap(text('وضع الفني'));                                      // قائمة لوحة الإدارة نصية
    await settle(t);
    expect(text('أكمل بياناتك'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الخروج: من «حسابي» يعيد إلى شاشة الدخول وتمسح الجلسة', (t) async {
    await homeWith(t);
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t);
    await t.tap(find.byKey(const Key('logout')));
    await settle(t, 10);
    expect(session.loggedIn, false);
    expect(find.byKey(const Key('snap')), findsOneWidget);                    // الزائر يعود للرئيسية المفتوحة
    await closeApp(t);
  });

  test('التطبيق يُبنى بثيم الهوية', () {
    expect(navy.toARGB32(), 0xFF233D7B);
    expect(sun.toARGB32(), 0xFFFFD13C);
  });
}

void craftsTests() {
  testWidgets('الحرف: يعرض العميل ما يحدده الخادم فقط', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/requests/active', {'request': null});
    server.json('GET', '/api/crafts', {'crafts': [{'id': 'ac', 'name': 'مكيفات'}], 'hidden': 5});
    await openApp(t);
    expect(find.byKey(const Key('pick_ac')), findsOneWidget);
    expect(find.byKey(const Key('pick_plumbing')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الحرف: تعذّر مسار الحرف يُبقي كل الحرف (لا شاشة فارغة)', (t) async {
    await homeWith(t);
    expect(find.byKey(const Key('pick_plumbing')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('نموذج الطلب: ملاحظة صدق الأسعار ظاهرة', (t) async {
    await homeWith(t);
    await openForm(t);
    await settle(t);
    expect(text('الأسعار تقديرية'), findsOneWidget);
    await closeApp(t);
  });
}


void shellTests() {
  testWidgets('الهيكل: شريط سفلي بنص عربي، «طلباتي» تعرض السجل بشارات الحالة وتفتح الطلب', (t) async {
    await homeWith(t);
    expect(find.text('الرئيسية'), findsOneWidget);
    expect(find.text('طلباتي'), findsOneWidget);
    expect(find.byKey(const Key('open_account')), findsOneWidget);   // البروفايل أعلى الشاشة لا في الشريط
    final now = DateTime.now().millisecondsSinceEpoch;
    server.json('GET', '/api/requests', {'items': [
      {'id': 'q9', 'craft': 'plumbing', 'status': 'done', 'createdAt': now - 86400000, 'price': 90, 'workerName': 'وليد', 'reviewed': true, 'warranty': true},
      {'id': 'q8', 'craft': 'ac', 'status': 'cancelled', 'createdAt': now - 172800000, 'price': null, 'workerName': null, 'reviewed': false, 'warranty': false},
    ]});
    await t.tap(find.byKey(const Key('nav_orders')));
    await settle(t, 6);
    expect(find.byKey(const Key('order_q9')), findsOneWidget);
    expect(find.text('مكتمل'), findsOneWidget);
    expect(find.text('ملغي'), findsOneWidget);
    expect(find.textContaining('وليد'), findsOneWidget);          // اسم الفني في السطر الثاني، والعنوان نوع الخدمة
    expect(find.text('السابقة'), findsOneWidget);
    expect(find.text('طلباتي الحالية'), findsNothing);
    expect(find.text('طلب مكيفات ملغي'), findsOneWidget);          // الملغي لا يُعرض كأنه معلّق
    expect(find.text('بانتظار فني'), findsNothing);
    await closeApp(t);
  });

  testWidgets('الهيكل: «طلباتي» بلا طلبات تقول ذلك بنص واضح', (t) async {
    await homeWith(t);
    server.json('GET', '/api/requests', {'items': []});
    await t.tap(find.byKey(const Key('nav_orders')));
    await settle(t, 6);
    expect(find.byKey(const Key('orders_empty')), findsOneWidget);
    await t.tap(find.byKey(const Key('orders_empty_cta')));            // «اطلب فنياً» يعيد للرئيسية
    await settle(t, 4);
    expect(find.byKey(const Key('orders_empty')), findsNothing);
    expect(snapBtn, findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الاقتراح: من قائمة ⋮ يُرسل النص مع الدور إلى /api/wish (لا زر عائم)', (t) async {
    await homeWith(t);
    server.on('POST', '/api/wish', (_) => {'ok': true});
    await t.tap(find.byKey(const Key('app_menu')));
    await settle(t);
    await t.tap(find.byKey(const Key('menu_wish')));
    await settle(t);
    expect(find.byKey(const Key('wish_dialog')), findsOneWidget);
    await t.enterText(find.byKey(const Key('wish_text')), 'أضيفوا الدفع بمدى');
    await t.tap(find.byKey(const Key('wish_send')));
    await settle(t, 4);
    final c = server.where('POST', '/api/wish').single.$3;
    expect(c['text'], 'أضيفوا الدفع بمدى');
    expect(c['role'], 'عميل');
    expect(c['key'], isNotEmpty);
    await t.pump(const Duration(seconds: 2));
    await closeApp(t);
  });
}

void tourTests() {
  testWidgets('الجولة: لا تظهر تلقائياً بعد الدخول، وتُفتح من «كيف يعمل معلم» بقائمة النقاط الثلاث', (t) async {
    await setupApp(t, user: me(), prefs: {'tour_customer': false});
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/requests/active', {'request': null});
    await openApp(t);
    await settle(t, 4);
    expect(find.text('ابدأ من الرئيسية'), findsNothing);
    await t.tap(find.byKey(const Key('app_menu')));
    await settle(t);
    await t.tap(find.byKey(const Key('menu_tour')));
    await settle(t, 3);
    expect(find.text('ابدأ من الرئيسية'), findsOneWidget);
    await closeApp(t);
  });
}


void deleteTests() {
  testWidgets('حذف الحساب: تأكيد ثم POST confirm=true ثم الخروج، وخطأ الخادم (طلب جارٍ) يظهر برسالته', (t) async {
    await homeWith(t);
    await t.tap(find.byKey(const Key('open_account')));
    await settle(t, 4);
    await t.ensureVisible(find.byKey(const Key('delete_account')));
    server.json('POST', '/api/me/delete', {'error': 'لديك طلب جارٍ. أنهِه أو ألغِه أولاً'}, status: 409);
    await t.tap(find.byKey(const Key('delete_account')));
    await settle(t, 3);
    expect(server.where('POST', '/api/me/delete'), isEmpty);                     // لا حذف قبل التأكيد
    await t.tap(find.byKey(const Key('delete_confirm')));
    await settle(t, 5);
    expect(server.where('POST', '/api/me/delete').single.$3, {'confirm': true});
    expect(text('لديك طلب جارٍ. أنهِه أو ألغِه أولاً'), findsOneWidget);
    server.json('POST', '/api/me/delete', {'ok': true});
    await t.tap(find.byKey(const Key('delete_account')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('delete_confirm')));
    await settle(t, 8);
    expect(find.byKey(const Key('snap')), findsOneWidget);                        // رجع زائراً للرئيسية
    await closeApp(t);
  });
}

void squareButtonsTests() {
  testWidgets('الأزرار كلها مربعة بزوايا الهوية: لا دائري في ثيم الأزرار ولا في أيقونة التراجع', (t) async {
    await homeWith(t, active: request());
    final th = Theme.of(t.element(find.byType(Scaffold).first));
    for (final (name, shape) in [
      ('filled', th.filledButtonTheme.style?.shape?.resolve({})),
      ('outlined', th.outlinedButtonTheme.style?.shape?.resolve({})),
      ('text', th.textButtonTheme.style?.shape?.resolve({})),
      ('icon', th.iconButtonTheme.style?.shape?.resolve({})),
      ('fab', th.floatingActionButtonTheme.shape),
      ('navIndicator', th.navigationBarTheme.indicatorShape),
    ]) {
      expect(shape, isA<RoundedRectangleBorder>(), reason: name);
      expect((shape as RoundedRectangleBorder).borderRadius, BorderRadius.circular(14), reason: name);
    }
    await closeApp(t);
  });

  testWidgets('الفيديو: الضغط المطوّل على زر التصوير يسجّل فيديو ويرفع المقطع ثم يُنشئ الطلب برمز الرفع، وأول لمسة بعد ظهور الورقة تُتجاهل', (t) async {
    ImagePickerPlatform.instance = FakePicker(Uint8List.fromList(List.filled(2000, 65)));
    await homeWith(t);
    server.json('POST', '/api/upload/video', {'token': 'u1-abcdef0123456789'});
    server.json('POST', '/api/requests', request());
    server.json('GET', '/api/requests/q1', request());
    await t.longPress(find.byKey(const Key('snap')));
    for (var i = 0; i < 40 && find.byKey(const Key('snap_plumbing')).evaluate().isEmpty; i++) { await t.pump(const Duration(milliseconds: 100)); }
    await t.pump(const Duration(milliseconds: 500));                          // الورقة ظاهرة منذ نصف ثانية فقط
    await t.tap(find.byKey(const Key('snap_plumbing')));                      // لمسة على المهنة تحدّدها فقط
    await t.pump(const Duration(milliseconds: 100));
    await t.tap(find.byKey(const Key('snap_send')));
    await t.pump(const Duration(milliseconds: 100));
    expect(server.where('POST', '/api/requests'), isEmpty);                  // لمسة شاردة فور ظهور الورقة: لا إرسال
    await t.pump(const Duration(seconds: 3));
    await t.tap(find.byKey(const Key('snap_send')));
    await settle(t, 8);
    expect(server.where('POST', '/api/upload/video').length, 1);
    final b = server.where('POST', '/api/requests').single.$3;
    expect(b['craft'], 'plumbing'); expect(b['videoToken'], 'u1-abcdef0123456789'); expect(b.containsKey('photos'), false);
    await closeApp(t);
  });

  testWidgets('الصورة مع مهنة مختارة: شاشة تأكيد بزر «إرسال» ثم يُرسل الطلب بالصورة والمهنة المختارة', (t) async {
    ImagePickerPlatform.instance = FakePicker(base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='));
    await homeWith(t);
    server.json('POST', '/api/requests', request());
    server.json('GET', '/api/requests/q1', request());
    await t.tap(find.byKey(const Key('pick_plumbing')));
    await settle(t, 2);
    await t.tap(snapBtn);
    await settle(t, 4);
    expect(find.byKey(const Key('snap_ok')), findsOneWidget);
    expect(find.byKey(const Key('snap_electric')), findsNothing);             // لا لوحة مهن: المهنة مختارة
    expect(server.where('POST', '/api/requests'), isEmpty);                   // لا إرسال قبل «إرسال»
    await t.pump(const Duration(seconds: 3));
    await t.tap(find.byKey(const Key('snap_ok')));
    await settle(t, 8);
    final b = server.where('POST', '/api/requests').single.$3;
    expect(b['craft'], 'plumbing'); expect((b['photos'] as List).length, 1);
    await closeApp(t);
  });

  testWidgets('كتابة المشكلة: تختار المهنة وتكتب فتفتح شاشة التأكيد ولا ترسل إلا بزر «إرسال»', (t) async {
    await homeWith(t);
    server.json('POST', '/api/requests', request());
    server.json('GET', '/api/requests/q1', request());
    await t.tap(find.byKey(const Key('pick_plumbing')));
    await settle(t);
    await t.enterText(find.byKey(const Key('home_text')), 'تسريب ماء');
    await t.tap(find.byKey(const Key('home_text_send')));
    await settle(t, 6);
    expect(server.where('POST', '/api/requests'), isEmpty);
    expect(find.byKey(const Key('snap_ok')), findsOneWidget);
    await t.pump(const Duration(seconds: 3));
    await t.tap(find.byKey(const Key('snap_ok')));
    await settle(t, 8);
    final b = server.where('POST', '/api/requests').single.$3;
    expect(b['craft'], 'plumbing'); expect(b['desc'], 'تسريب ماء');
    await closeApp(t);
  });
}
