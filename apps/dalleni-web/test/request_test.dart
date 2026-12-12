import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/request_screen.dart';
import 'helpers.dart';
import 'package:fanni/realtime.dart';
import 'package:fanni/ui/tracking.dart';
import 'package:latlong2/latlong.dart';

Map<String, dynamic> wk({String name = 'وليد', String craft = 'plumbing', double rating = 4.8, int rc = 5, bool shop = true}) => {
      'id': 'w1', 'name': name, 'craft': craft, 'phone': '966555000111', 'distanceKm': 2.4, 'etaMin': 5, 'lat': 21.55, 'lng': 39.18,
      'rating': rating, 'ratingCount': rc, 'jobs': 9, 'verified': true, 'shopName': shop ? 'مؤسسة النور' : null, 'photo': null, 'state': 'busy',
    };

Future<void> openWith(WidgetTester t, Map<String, dynamic> req) async {
  await setupApp(t, user: me());
  server.json('GET', '/api/coverage', coverage());
  server.json('GET', '/api/me', me());
  server.json('GET', '/api/requests/active', {'request': req});
  server.json('GET', '/api/requests/q1', req);
  await openApp(t);
  await t.tap(find.byKey(const Key('order')));   // لا يُفتح الطلب تلقائياً بعد الدخول: العميل يفتحه بنفسه
  await settle(t);
}

Map<String, dynamic> offer(String id, String name, num price, num eta, {bool best = false, double rating = 4.5}) => {
      'id': id, 'price': price, 'etaMin': eta, if (best) 'best': true, 'score': best ? 91 : 68,
      'worker': {'id': 'w$id', 'name': name, 'craft': 'ac', 'rating': rating, 'ratingCount': 5, 'jobs': 9, 'verified': true, 'photo': null, 'state': 'free'},
    };

void main() {
  warrantyTests();
  problemTests();
  ticketTests();
  paidTests();
  codeReceiptTests();
  testWidgets('البحث: رسالة هادئة بلا تفاصيل الكواليس، ولا يمكن الخروج إلى طريق مسدود', (t) async {
    await openWith(t, request());
    expect(text('نبحث عن فني لك'), findsOneWidget);
    expect(find.textContaining('يوماً أو يومين'), findsNothing);   // بلا إطالة
    expect(find.textContaining('محلات'), findsNothing);
    expect(find.textContaining('ترشيح'), findsNothing);
    expect(find.textContaining('فريقنا'), findsNothing);
    expect(find.descendant(of: find.byType(AppBar), matching: find.byTooltip('الرئيسية')), findsOneWidget);
    expect(find.byKey(const Key('back_map')), findsNothing, reason: 'زر الخريطة حُذف: الرئيسية في الشريط العلوي');
    await closeApp(t);
  });

  testWidgets('البحث: لوحة بطول محتواها تلاصق أسفل الشاشة، والخريطة تأخذ المتبقي بلا فراغ أبيض', (t) async {
    await openWith(t, request());
    final screen = t.view.physicalSize / t.view.devicePixelRatio;
    final panel = t.getRect(find.byKey(const Key('track_panel')));
    final bar = t.getRect(find.byType(NavigationBar));
    expect(bar.bottom, closeTo(screen.height, 1), reason: 'الشريط السفلي ظاهر في صفحة الطلب');
    expect(panel.bottom, closeTo(bar.top, 1), reason: 'اللوحة تنتهي عند الشريط السفلي بلا فراغ');
    expect(panel.height, lessThan(screen.height * .62 + 1));
    expect(panel.top, greaterThan(150), reason: 'الخريطة ظاهرة فوقها');
    await closeApp(t);
  });

  testWidgets('الانتظار: الرسالة نفسها بلا ذكر للمحلات أو المتابعة اليدوية', (t) async {
    await openWith(t, request(status: 'waiting', contacted: 0, delivered: 0));
    expect(text('نبحث عن فني لك'), findsOneWidget);
    expect(find.textContaining('فريقنا'), findsNothing);
    expect(find.textContaining('آلي'), findsNothing);
    await closeApp(t);
  });

  testWidgets('الانتهاء: التقييم أعلى الشاشة قبل الفاتورة والإيصال (لا يختفي تحت الطي)', (t) async {
    await openWith(t, request(status: 'done', w: wk()));
    final rate = t.getTopLeft(text('انتهت الخدمة. كيف كانت؟')).dy;
    expect(rate, lessThan(t.getTopLeft(find.byKey(const Key('receipt_btn'))).dy));
    await closeApp(t);
  });

  testWidgets('الإلغاء: الزر يسمّى «إلغاء الطلب» لا «تراجع»', (t) async {
    await openWith(t, request());
    await t.tap(find.byKey(const Key('req_menu')));
    await settle(t);
    expect(find.widgetWithText(PopupMenuItem<String>, 'إلغاء الطلب'), findsOneWidget);   // في قائمة ⋯ لا بجانب الزر الرئيسي
    expect(find.text('تراجع'), findsNothing);
    await closeApp(t);
  });

  testWidgets('الإلغاء: «تخطي» السبب يلغي الطلب بلا سبب', (t) async {
    await openWith(t, request());
    server.json('POST', '/api/requests/q1/cancel', request(status: 'cancelled'));
    server.json('GET', '/api/requests/active', {'request': null});
    await t.tap(find.byKey(const Key('req_menu')));
    await settle(t);
    await t.tap(find.byKey(const Key('cancel_request')));
    await settle(t);
    await t.tap(find.byKey(const Key('confirm_yes')));
    await settle(t);
    await t.tap(find.byKey(const Key('why_skip')));
    await settle(t);
    expect(server.where('POST', '/api/requests/q1/cancel').single.$3.containsKey('reason'), isFalse);
    expect(find.byKey(const Key('snap')), findsOneWidget);                 // عودة مباشرة للرئيسية
    await closeApp(t);
  });

  testWidgets('الإلغاء: يرسل cancel ثم يعود للرئيسية مباشرة بلا زر وسيط', (t) async {
    await openWith(t, request());
    server.json('POST', '/api/requests/q1/cancel', request(status: 'cancelled'));
    server.json('GET', '/api/requests/active', {'request': null});
    await t.tap(find.byKey(const Key('req_menu')));
    await settle(t);
    await t.tap(find.byKey(const Key('cancel_request')));
    await settle(t);
    // ورقة التأكيد تجلس فوق الشريط السفلي مباشرة: الشريط ظاهر وغير مغطى، وزرّاها عريضان جنباً إلى جنب
    final screen = t.view.physicalSize / t.view.devicePixelRatio;
    final bar = t.getRect(find.byType(NavigationBar));
    final yes = t.getRect(find.byKey(const Key('confirm_yes'))), no = t.getRect(find.byKey(const Key('confirm_no')));
    expect(bar.bottom, closeTo(screen.height, 4)); expect(yes.bottom, lessThanOrEqualTo(bar.top), reason: 'الأزرار فوق الشريط لا تحته');
    expect(yes.height, closeTo(no.height, 1)); expect(yes.top, closeTo(no.top, 1)); expect(yes.width, greaterThan(screen.width * .35)); expect(no.width, greaterThan(screen.width * .25));
    expect(t.getRect(find.byKey(const Key('confirm_yes'))).bottom + 30, greaterThan(bar.top), reason: 'بلا فراغ أبيض بين الأزرار والشريط');
    await t.tap(find.byKey(const Key('confirm_yes')));
    await settle(t);
    expect(find.byKey(const Key('cancel_reason_dialog')), findsOneWidget);   // يُسأل عن السبب قبل الإرسال
    expect(server.where('POST', '/api/requests/q1/cancel').length, 0);
    await t.tap(find.byKey(const Key('why_too_slow')));
    await settle(t);
    expect(server.where('POST', '/api/requests/q1/cancel').length, 1);
    expect(server.where('POST', '/api/requests/q1/cancel').single.$3['reason'], 'too_slow');
    expect(find.byKey(const Key('back_home')), findsNothing);              // لا زر «الرئيسية» الوسيط
    expect(find.byKey(const Key('snap')), findsOneWidget);                 // عودة مباشرة للرئيسية
    await closeApp(t);
  });

  testWidgets('الترشيح: بطاقة المرشَّح تؤكَّد بزر واحد فيُرسل referralId وتتحول الشاشة للمتابعة', (t) async {
    final nom = {'referralId': 'f1', 'workerName': 'أحمد', 'photo': null, 'verified': false, 'jobs': 0, 'rating': 0, 'ratingCount': 0, 'etaMin': 30, 'shopName': 'محل الأمل', 'shopRating': 0};
    await openWith(t, request(nominated: [nom]));
    expect(text('وجدنا لك حرفياً مرشَّحاً'), findsOneWidget);
    expect(text('أحمد'), findsOneWidget);
    expect(text('رشّحه محل الأمل · يصل خلال 30 دقيقة'), findsOneWidget);
    server.json('POST', '/api/requests/q1/accept', request(status: 'assigned', w: wk(name: 'أحمد')));
    await t.tap(find.byKey(const Key('nom_accept')));
    await settle(t);
    expect(server.where('POST', '/api/requests/q1/accept').single.$3['referralId'], 'f1');
    expect(text('تم القبول'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'اتصال بالفني'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الترشيح: «لا شكراً» يرسل reject ويُبقي البحث', (t) async {
    final nom = {'referralId': 'f1', 'workerName': 'أحمد', 'photo': null, 'verified': false, 'jobs': 0, 'rating': 0, 'ratingCount': 0, 'etaMin': 30, 'shopName': 'محل الأمل', 'shopRating': 0};
    await openWith(t, request(nominated: [nom]));
    server.json('POST', '/api/requests/q1/reject', request());
    await t.tap(find.byKey(const Key('nom_reject')));
    await settle(t);
    expect(server.where('POST', '/api/requests/q1/reject').single.$3['referralId'], 'f1');
    expect(text('وجدنا لك حرفياً'), findsNothing);
    await closeApp(t);
  });

  testWidgets('العروض: «الأفضل» مرة واحدة على أول عرض، والاختيار يرسل offerId', (t) async {
    await openWith(t, request(status: 'open', offers: [offer('b1', 'سالم', 90, 15, best: true), offer('b2', 'أبو خالد', 150, 20)]));
    expect(text('وصلك عروض، اختر الفني المناسب'), findsOneWidget);       // العنوان يطابق وجود عروض
    expect(text('بانتظار عروض الفنيين القريبين'), findsNothing);
    expect(find.text('الأفضل'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'اختيار'), findsNWidgets(2));
    expect(text('90 ريال'), findsOneWidget);
    expect(text('يصل خلال 15 دقيقة'), findsOneWidget);
    server.json('POST', '/api/requests/q1/accept', request(status: 'assigned', price: 90, w: wk(name: 'سالم')));
    await t.tap(find.widgetWithText(FilledButton, 'اختيار').first);
    await settle(t);
    expect(server.where('POST', '/api/requests/q1/accept').single.$3['offerId'], 'b1');
    expect(text('السعر المتفق عليه: 90 ريال'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('العروض: الكشف المجاني يظهر بوضوح بلا سعر', (t) async {
    await openWith(t, request(status: 'open', offers: [{...offer('b3', 'خالد', 0, 10, best: true), 'free': true}, offer('b2', 'أبو خالد', 150, 20)]));
    expect(text('كشف مجاني · بسيارته'), findsOneWidget);
    expect(text('150 ريال'), findsOneWidget);
    expect(find.text('0'), findsNothing);
    await closeApp(t);
  });

  testWidgets('بلا عروض بعد: رسالة واضحة لا قائمة فارغة', (t) async {
    await openWith(t, request(status: 'open'));
    expect(text('ستظهر العروض هنا'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('المعيَّن: بيانات الفني كاملة (الاسم، المحل، التقييم، البعد) وزر الاتصال يفتح tel', (t) async {
    await openWith(t, request(status: 'enroute', w: wk()));
    expect(text('وليد'), findsOneWidget);
    expect(text('مرشَّح من مؤسسة النور'), findsOneWidget);
    expect(text('على بعد 2.4 كم'), findsOneWidget);
    expect(text('4.8 (5)'), findsOneWidget);
    expect(text('موثّق'), findsOneWidget);
    await t.tap(find.widgetWithText(FilledButton, 'اتصال بالفني'));
    await settle(t);
    expect(launched.single, 'tel:+966555000111');
    await closeApp(t);
  });

  testWidgets('الاتصال: فشل فتح الاتصال لا يكسر الشاشة', (t) async {
    await openWith(t, request(status: 'assigned', w: wk()));
    await closeApp(t);
    await setupApp(t, user: me(), launcherWorks: false);
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/requests/active', {'request': request(status: 'assigned', w: wk())});
    server.json('GET', '/api/requests/q1', request(status: 'assigned', w: wk()));
    await openApp(t);
    await t.tap(find.byKey(const Key('order')));
    await settle(t);
    await t.tap(find.widgetWithText(FilledButton, 'اتصال بالفني'));
    await settle(t);
    expect(text('وليد'), findsOneWidget);       // الشاشة سليمة
    await closeApp(t);
  });

  testWidgets('الانتهاء: التقييم يُرسل بنجوم الفني والمحل، ثم شكر وزر الرئيسية', (t) async {
    await openWith(t, request(status: 'done', w: wk()));
    expect(text('انتهت الخدمة. كيف كانت؟'), findsOneWidget);
    server.json('POST', '/api/requests/q1/review', request(status: 'done', w: wk(), reviewed: true));
    server.json('GET', '/api/requests/q1', request(status: 'done', w: wk(), reviewed: true));
    await t.tap(find.byKey(const Key('add_note')));
    await t.pump();
    if (find.byKey(const Key('star_s_5')).evaluate().isNotEmpty) await t.tap(find.byKey(const Key('star_s_5')));
    await t.pump();
    expect(server.where('POST', '/api/requests/q1/review'), isEmpty);   // تقييم المحل وحده لا يرسل
    await t.tap(find.byKey(const Key('star_w_5')));
    await settle(t);
    final b = server.where('POST', '/api/requests/q1/review').single.$3;
    expect(b['workerRating'], 5.0);
    if (wk()['shopName'] != null) expect(b['shopRating'], 5.0);
    expect(text('شكراً لتقييمك'), findsOneWidget);
    server.json('GET', '/api/requests/active', {'request': null});   // بعد الإنهاء/الإلغاء لا طلب نشط في الخادم
    await t.tap(find.byKey(const Key('back_home')));
    await settle(t);
    expect(find.byKey(const Key('snap')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الانتهاء: فتح نزاع يرسل النص ويعطي تأكيداً', (t) async {
    await openWith(t, request(status: 'done', w: wk()));
    server.json('POST', '/api/requests/q1/dispute', request(status: 'done', w: wk()));
    await t.tap(find.byKey(const Key('dispute_btn')));
    await settle(t);
    await t.enterText(find.byType(TextField).last, 'الفني كسر القطعة');
    await t.tap(find.byKey(const Key('dispute_send')));
    await settle(t);
    expect(server.where('POST', '/api/requests/q1/dispute').single.$3['text'], 'الفني كسر القطعة');
    expect(text('وصل بلاغك'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('زر الرئيسية في الأعلى يعيد للخريطة من أي حالة', (t) async {
    await openWith(t, request(status: 'enroute', w: wk()));
    server.json('GET', '/api/requests/active', {'request': null});   // بعد الإنهاء/الإلغاء لا طلب نشط في الخادم
    await t.tap(find.descendant(of: find.byType(AppBar), matching: find.byTooltip('الرئيسية')));
    await settle(t);
    expect(find.byKey(const Key('snap')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('طلب غير موجود: رسالة الخطأ تظهر بدل دوران لا ينتهي', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/requests/active', {'request': request()});
    server.json('GET', '/api/requests/q1', {'error': 'غير موجود'}, status: 404);
    await openApp(t);
    await t.tap(find.byKey(const Key('order')));
    await settle(t);
    expect(text('غير موجود'), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
    await closeApp(t);
  });
}


void warrantyTests() {
  Map<String, dynamic> paid({bool open = false, int days = 6}) => {...request(status: 'done', w: wk()), 'paymentMethod': 'cash', 'price': 80, 'bill': {'items': [], 'total': 80, 'status': 'approved'}, 'warrantyUntil': DateTime.now().millisecondsSinceEpoch + days * 86400000, 'warrantyOpen': open};

  testWidgets('الضمان: طلب مدفوع بمدة سارية يعرض بطاقة الضمان، والبلاغ يُرسل نصه', (t) async {
    await openWith(t, paid());
    expect(find.byKey(const Key('warranty_card')), findsOneWidget);
    server.json('POST', '/api/requests/q1/warranty', {...paid(open: true)});
    await t.tap(find.byKey(const Key('warranty_btn')));
    await settle(t, 3);
    await t.enterText(find.byKey(const Key('warranty_text')), 'التسريب رجع');
    await t.tap(find.byKey(const Key('warranty_send')));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/warranty').single.$3, {'text': 'التسريب رجع'});
    expect(text('وصل بلاغك، ونتابعه معك'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الضمان: بلاغ مفتوح يعرض «قيد المتابعة»، وانتهاء المدة يخفي البطاقة', (t) async {
    await openWith(t, paid(open: true));
    expect(find.byKey(const Key('warranty_open')), findsOneWidget);
    expect(find.byKey(const Key('warranty_card')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الضمان: طلب منتهي المدة بلا بطاقة', (t) async {
    await openWith(t, paid(days: -2));
    expect(find.byKey(const Key('warranty_card')), findsNothing);
    await closeApp(t);
  });
}


void paidTests() {
  Map<String, dynamic> ask() => {...request(status: 'done', w: wk()), 'paymentMethod': 'cash', 'price': 80, 'bill': {'items': [], 'total': 80, 'status': 'approved'}, 'paidAsk': true};

  testWidgets('سؤال الدفع: «لا، لم أدفع» يرسل paid=false، و«نعم» paid=true', (t) async {
    await openWith(t, ask());
    expect(text('هل دفعت 80 ريال كاشاً للفني؟'), findsOneWidget);
    server.json('POST', '/api/requests/q1/paid', {...ask(), 'paidAsk': false});
    await t.tap(find.byKey(const Key('paid_no')));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/paid').single.$3, {'paid': false});
    expect(find.byKey(const Key('paid_ask')), findsNothing);
    await closeApp(t);
    await openWith(t, ask());
    server.json('POST', '/api/requests/q1/paid', {...ask(), 'paidAsk': false});
    await t.tap(find.byKey(const Key('paid_yes')));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/paid').single.$3, {'paid': true});
    await closeApp(t);
  });
}


void codeReceiptTests() {
  testWidgets('رمز الوصول: يظهر للعميل أثناء الطريق بأرقامه', (t) async {
    await openWith(t, {...request(status: 'enroute', w: wk()), 'arrivalCode': '4821'});
    expect(find.byKey(const Key('arrival_code')), findsOneWidget);
    expect(text('رمز الوصول: 4821'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('خريطة التتبع: أثناء الطريق خريطة كاملة بخط الطريق وورقة سفلية، وتتحدث نقطة الفني مع workerLocation', (t) async {
    await openWith(t, request(status: 'enroute', w: {...wk(), 'lat': 21.55, 'lng': 39.18}));
    expect(find.byType(TrackingMap), findsOneWidget);
    expect(find.byKey(const Key('track_sheet')), findsOneWidget);
    expect(find.byKey(const Key('route_layer')), findsOneWidget);
    expect(t.widget<TrackingMap>(find.byType(TrackingMap)).him, const LatLng(21.55, 39.18));
    Realtime.inject(RtEvent('workerLocation', {'requestId': 'q1', 'lat': 21.545, 'lng': 39.175, 'distanceKm': 0.6, 'etaMin': 2}));
    await settle(t, 4);
    expect(t.widget<TrackingMap>(find.byType(TrackingMap)).him, const LatLng(21.545, 39.175));
    expect(find.byKey(const Key('eta_chip')), findsOneWidget);
    expect(text('يصل خلال 2 دقيقة'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('رمز الوصول: لا يظهر بعد الوصول والتنفيذ (يأتي null من الخادم)', (t) async {
    await openWith(t, {...request(status: 'working', w: wk()), 'arrivalCode': null});
    expect(find.byKey(const Key('arrival_code')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الإيصال: زر «عرض الإيصال» يفتح الإيصال بتفصيل البنود والإجمالي', (t) async {
    await openWith(t, {...request(status: 'done', w: wk(), reviewed: true), 'paymentMethod': 'cash', 'price': 130});
    server.json('GET', '/api/requests/q1/receipt', {'number': 'Q1', 'at': DateTime.now().millisecondsSinceEpoch, 'craft': 'مكيفات', 'worker': 'وليد', 'items': [{'name': 'فحص', 'price': 50, 'qty': 1}, {'name': 'تنظيف', 'price': 80, 'qty': 1}], 'total': 130, 'method': 'كاش'});
    await t.tap(find.byKey(const Key('receipt_btn')));
    await settle(t, 4);
    expect(find.byKey(const Key('receipt_title')), findsOneWidget);
    await t.tap(find.byKey(const Key('receipt_share')));
    await settle(t, 2);
    expect(launched.single, contains('wa.me/?text='));
    expect(text('فحص × 1'), findsOneWidget);
    expect(text('130 ريال'), findsWidgets);
    await closeApp(t);
  });
}


void problemTests() {
  testWidgets('مدخل واحد للمشكلة داخل الضمان: «السعر» يرسل بلاغاً بفئته', (t) async {
    final r = {...request(status: 'done', w: wk(), reviewed: false), 'paymentMethod': 'cash', 'price': 80, 'bill': {'items': [], 'total': 80, 'status': 'approved'}, 'warrantyUntil': DateTime.now().millisecondsSinceEpoch + 6 * 86400000};
    await openWith(t, r);
    server.json('POST', '/api/requests/q1/complain', r);
    await t.ensureVisible(find.byKey(const Key('dispute_btn')));
    await t.tap(find.byKey(const Key('dispute_btn')));
    await settle(t);
    await t.tap(find.byKey(const Key('problem_price')));
    await settle(t);
    expect(server.where('POST', '/api/requests/q1/complain').single.$3, {'category': 'price'});
    await closeApp(t);
  });

  test('ترتيب العروض: الأرخص يقدّم المجاني، والأسرع، والتقييم', () {
    final o = [
      {'id': 'a', 'price': 90, 'etaMin': 12, 'worker': {'rating': 4.8}},
      {'id': 'b', 'free': true, 'etaMin': 25, 'worker': {'rating': 4.9}},
      {'id': 'c', 'price': 60, 'etaMin': 35, 'worker': {'rating': 4.2}},
    ];
    String ids(String by) => sortOffers(o, by).map((x) => x['id']).join();
    expect(ids('best'), 'abc');
    expect(ids('price'), 'bca');
    expect(ids('eta'), 'abc');
    expect(ids('rating'), 'bac');
  });
}

void ticketTests() {
  Map<String, dynamic> active({Map<String, dynamic>? ticket}) => {...request(status: 'working', w: wk()), if (ticket != null) 'ticket': ticket};

  testWidgets('البلاغ العام: زر العلم يفتح نافذة بفئات، ويرسل الفئة والنص إلى complain', (t) async {
    await openWith(t, active());
    server.json('POST', '/api/requests/q1/complain', {...active(ticket: {'id': 't1', 'status': 'open_supervisor', 'label': 'وصل بلاغك إلى فريق معلم ونعمل على حله', 'resolution': null, 'canEscalate': false}), 'ok': true});
    await t.tap(find.byKey(const Key('report_btn')));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('cat_no_show')));
    await t.enterText(find.byKey(const Key('report_text')), 'لم يحضر في الموعد');
    await t.tap(find.byKey(const Key('report_send')));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/complain').single.$3, {'category': 'no_show', 'text': 'لم يحضر في الموعد'});
    expect(find.byKey(const Key('ticket_card')), findsOneWidget);
    expect(text('وصل بلاغك إلى فريق معلم ونعمل على حله'), findsOneWidget);
    for (final w in ['مشرف', 'محل']) { expect(find.descendant(of: find.byKey(const Key('ticket_card')), matching: find.textContaining(w)), findsNothing); }
    await closeApp(t);
  });

  testWidgets('بعد إجراء المشرف: العميل يرى «فني آخر في طريقه» ويصعّد إن لم تُحل', (t) async {
    await openWith(t, active(ticket: {'id': 't1', 'status': 'resolved', 'label': 'اتُّخذ إجراء لحل بلاغك', 'resolution': {'type': 'replacement', 'note': null, 'amount': 0}, 'canEscalate': true}));
    expect(text('فني آخر في طريقه إليك بلا أي كلفة عليك'), findsOneWidget);
    server.json('POST', '/api/requests/q1/ticket', {...active(ticket: {'id': 't1', 'status': 'open_admin', 'label': 'بلاغك عند فريق معلم وسنتواصل معك قريباً', 'resolution': null, 'canEscalate': false})});
    await t.tap(find.byKey(const Key('ticket_escalate')));
    await settle(t, 4);
    expect(server.where('POST', '/api/requests/q1/ticket'), hasLength(1));
    expect(text('بلاغك عند فريق معلم وسنتواصل معك قريباً'), findsOneWidget);
    expect(find.byKey(const Key('ticket_escalate')), findsNothing);
    await closeApp(t);
  });

  testWidgets('عمل الضمان: لا زر بلاغ على طلب الضمان نفسه', (t) async {
    await openWith(t, {...active(), 'warrantyJob': true});
    expect(find.byKey(const Key('report_btn')), findsNothing);
    await closeApp(t);
  });
}
