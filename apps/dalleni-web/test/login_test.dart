import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/main.dart';
import 'package:fanni/session.dart';
import 'package:fanni/api.dart';
import 'package:fanni/native.dart';
import 'helpers.dart';

void routesAfterLogin({bool worker = false}) {
  server.json('GET', '/api/me', me(role: worker ? 'worker' : 'customer'));
  server.json('GET', '/api/coverage', coverage());
  server.json('GET', '/api/requests/active', {'request': null});
  server.json('POST', '/api/me/role', {'ok': true, 'role': 'worker'});
}

void main() {
  tearDown(() { Native.appleFn = (_) async => null; Native.googleFn = (_, _) async => null; Native.canSheetFn = () async => false; Native.sheetFn = (_) async => null; });
  introTests();
  inAppSignInTests();
  offlineTests();
  testWidgets('الدخول: زرّا Google وApple يظهران عند تفعيلهما، ودخول التجربة مخفي', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': ['google', 'apple'], 'dev': false});
    await openLogin(t);
    expect(text('المتابعة بحساب Google'), findsOneWidget);
    expect(text('المتابعة بحساب Apple'), findsOneWidget);
    expect(text('دخول التجربة'), findsNothing);
    expect(find.byType(TextField), findsNothing);
    await closeApp(t);
  });

  testWidgets('Apple داخل التطبيق: نافذة النظام ثم رمز الهوية للخادم دون فتح متصفح', (t) async {
    await setupApp(t);
    routesAfterLogin();
    server.json('GET', '/api/auth/providers', {'providers': ['google', 'apple'], 'dev': false});
    server.json('POST', '/api/auth/start', {'url': 'https://appleid.apple.com/auth/authorize?client_id=x&state=ST.1&nonce=NN', 'handoff': 'h1'});
    server.json('POST', '/auth/apple/callback', {'ok': true});
    server.json('GET', '/api/auth/poll', {'status': 'ok', 'token': 'tok-ap'});
    Native.appleFn = (nonce) async => nonce == 'NN' ? {'id_token': 'IDT', 'given': 'نورة', 'family': 'سعد'} : null;
    await openLogin(t);
    await t.tap(text('المتابعة بحساب Apple'));
    await settle(t, 12);
    final cb = server.where('POST', '/auth/apple/callback').single.$3;
    expect(cb['id_token'], 'IDT');
    expect(cb['state'], 'ST.1');
    expect(cb['user'], contains('نورة'));
    expect(session.loggedIn, true);
    await closeApp(t);
  });

  testWidgets('Apple داخل التطبيق: إلغاء النافذة لا يدخل ولا يظهر خطأ', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': ['apple'], 'dev': false});
    server.json('POST', '/api/auth/start', {'url': 'https://appleid.apple.com/auth/authorize?state=S&nonce=N', 'handoff': 'h2'});
    Native.appleFn = (nonce) async => {'cancelled': '1'};
    await openLogin(t);
    await t.tap(text('المتابعة بحساب Apple'));
    await settle(t, 8);
    expect(server.where('POST', '/auth/apple/callback'), isEmpty);
    expect(session.loggedIn, false);
    expect(find.textContaining('لم يكتمل'), findsNothing);
    await closeApp(t);
  });

  testWidgets('الدخول: نموذج المراجعة مخفي عن المستخدم، ويظهر بخمس ضغطات على الشعار بلا رمز معروض', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': ['google', 'apple'], 'dev': false, 'review': true});
    server.json('POST', '/api/auth/otp', {'ok': true});
    await openLogin(t);
    expect(find.byType(TextField), findsNothing);
    expect(text('أرسل الرمز'), findsNothing);
    expect(text('أنا فني'), findsNothing);
    for (var i = 0; i < 5; i++) { await t.tap(find.byKey(const Key('brand_logo_tap'))); await t.pump(); }
    await settle(t);
    expect(text('دخول الحساب التجريبي (للمراجعة)'), findsOneWidget);
    expect(text('دخول التجربة (للمطوّر)'), findsNothing);
    await t.enterText(find.byType(TextField).first, '966500009911');
    await t.tap(text('أرسل الرمز'));
    await settle(t);
    expect(find.textContaining('وضع التجربة: رمزك'), findsNothing);
    await closeApp(t);
  });

  testWidgets('الدخول: بلا مزوّدين ولا وضع تجربة تظهر رسالة التجهيز لا شاشة فارغة', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': [], 'dev': false});
    await openLogin(t);
    expect(text('جارٍ تجهيز تسجيل الدخول'), findsOneWidget);
    expect(text('المتابعة بحساب Google'), findsNothing);
    await closeApp(t);
  });

  testWidgets('رمز التجربة: إرسال الرقم ثم الرمز يدخلان إلى الخريطة', (t) async {
    await setupApp(t);
    routesAfterLogin();
    server.json('GET', '/api/auth/providers', {'providers': [], 'dev': true});
    server.json('POST', '/api/auth/otp', {'ok': true, 'devCode': '4821'});
    server.json('POST', '/api/auth/verify', {'token': 'tok-1', 'user': {'id': 'u1'}});
    await openLogin(t);
    await t.enterText(find.byType(TextField).first, '0500000001');
    await t.tap(text('أرسل الرمز'));
    await settle(t);
    expect(server.where('POST', '/api/auth/otp').single.$3['phone'], '0500000001');
    expect(text('رمزك 4821'), findsOneWidget);
    await t.enterText(find.byType(TextField).last, '4821');
    await t.tap(find.widgetWithText(FilledButton, 'دخول'));
    await settle(t, 12);
    final v = server.where('POST', '/api/auth/verify').single.$3;
    expect(v['code'], '4821');
    expect(v['role'], 'customer');
    expect(session.loggedIn, true);
    await t.tap(find.byKey(const Key('nav_home')));   // يبقى المستخدم حيث كان (طلباتي) بعد الدخول بلا إعادة تحميل
    await settle(t);
    expect(find.byKey(const Key('snap')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('رمز خاطئ: تظهر رسالة الخادم ونبقى في شاشة الدخول', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': [], 'dev': true});
    server.json('POST', '/api/auth/otp', {'ok': true, 'devCode': '1111'});
    server.json('POST', '/api/auth/verify', {'error': 'الرمز غير صحيح'}, status: 400);
    await openLogin(t);
    await t.enterText(find.byType(TextField).first, '0500000001');
    await t.tap(text('أرسل الرمز'));
    await settle(t);
    await t.enterText(find.byType(TextField).last, '9999');
    await t.tap(find.widgetWithText(FilledButton, 'دخول'));
    await settle(t);
    expect(text('الرمز غير صحيح'), findsOneWidget);
    expect(session.loggedIn, false);
    await closeApp(t);
  });

  testWidgets('اختيار «أنا فني» يرسل الدور worker', (t) async {
    await setupApp(t);
    routesAfterLogin(worker: true);
    server.json('GET', '/api/auth/providers', {'providers': [], 'dev': true});
    server.json('POST', '/api/auth/otp', {'ok': true, 'devCode': '2222'});
    server.json('POST', '/api/auth/verify', {'token': 'tok-w', 'user': {'id': 'u1'}});
    await openLogin(t);
    await t.tap(text('أنا فني'));
    await t.pump();
    await t.enterText(find.byType(TextField).first, '0500000002');
    await t.tap(text('أرسل الرمز'));
    await settle(t);
    await t.enterText(find.byType(TextField).last, '2222');
    await t.tap(find.widgetWithText(FilledButton, 'دخول'));
    await settle(t, 12);
    expect(server.where('POST', '/api/auth/verify').single.$3['role'], 'worker');
    expect(session.workerMode, true);
    await closeApp(t);
  });

  testWidgets('Google: يبدأ الدخول ويفتح الرابط الخارجي ثم يكمل عند جاهزية النتيجة', (t) async {
    await setupApp(t);
    routesAfterLogin();
    var polls = 0;
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    server.json('POST', '/api/auth/start', {'url': 'https://accounts.google.com/o/oauth2/v2/auth?x=1', 'handoff': 'h1'});
    server.on('GET', '/api/auth/poll', (_) => ++polls < 2 ? {'status': 'pending'} : {'status': 'ok', 'token': 'tok-g'});
    await openLogin(t);
    await t.tap(text('المتابعة بحساب Google'));
    await t.pump(const Duration(milliseconds: 300));
    expect(launched.single, startsWith('https://accounts.google.com'));
    expect(text('أكمل الدخول في المتصفح'), findsOneWidget);          // حالة الانتظار ظاهرة مع «أكملت الدخول»
    expect(text('أكملت الدخول'), findsOneWidget);
    await t.pump(const Duration(seconds: 3));
    await t.pump(const Duration(seconds: 3));
    await settle(t, 6);
    expect(session.loggedIn, true);
    await t.tap(find.byKey(const Key('nav_home')));   // يبقى المستخدم حيث كان (طلباتي) بعد الدخول بلا إعادة تحميل
    await settle(t);
    expect(find.byKey(const Key('snap')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('Google: فشل فتح المتصفح يعرض رسالة واضحة ولا ينهار', (t) async {
    await setupApp(t, launcherWorks: false);
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    server.json('POST', '/api/auth/start', {'url': 'https://accounts.google.com/x', 'handoff': 'h1'});
    await openLogin(t);
    await t.tap(text('المتابعة بحساب Google'));
    await settle(t);
    expect(text('تعذّر فتح المتصفح'), findsOneWidget);
    expect(session.loggedIn, false);
    await closeApp(t);
  });

  testWidgets('Google: خطأ الخادم عند البدء يظهر للمستخدم', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    server.json('POST', '/api/auth/start', {'error': 'مزوّد غير مفعّل'}, status: 400);
    await openLogin(t);
    await t.tap(text('المتابعة بحساب Google'));
    await settle(t);
    expect(text('مزوّد غير مفعّل'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الاستئناف: دخول معلّق محفوظ يكتمل تلقائياً عند فتح التطبيق (بعد قتل المتصفح للتطبيق)', (t) async {
    await setupApp(t, prefs: {'pending_h': 'h9', 'pending_role': 'worker'});
    routesAfterLogin(worker: true);
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    server.json('GET', '/api/auth/poll', {'status': 'ok', 'token': 'tok-r'});
    await openLogin(t);
    await settle(t, 12);
    expect(session.loggedIn, true);
    expect(session.workerMode, true);
    expect(text('ما حرفتك؟'), findsOneWidget);                     // فني بلا ملف → نموذج الملف لا واجهة العميل
    await closeApp(t);
  });

  testWidgets('الاستئناف: رمز تسليم منتهٍ يُهمل بصمت ويبقى المستخدم في شاشة الدخول', (t) async {
    await setupApp(t, prefs: {'pending_h': 'old'});
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    server.json('GET', '/api/auth/poll', {'status': 'unknown'});
    await openLogin(t);
    await settle(t);
    expect(session.loggedIn, false);
    expect(text('المتابعة بحساب Google'), findsOneWidget);
    await closeApp(t);
  });

  test('الإصدار: DalleniApp موجود', () {
    expect(const DalleniApp(), isA<Widget>());
  });
}

void offlineTests() {
  testWidgets('شبكة معطّلة عند الفتح: يعاد المحاولة ثم تظهر رسالة الانقطاع وزر إعادة المحاولة لا شاشة الدخول، والزر يكمل عند عودة الشبكة', (t) async {
    await setupApp(t, prefs: {'token': 'tok'});
    Session.retryDelay = const Duration(milliseconds: 10);
    var up = false;
    server.on('GET', '/api/me', (_) => up ? me() : (-1, null));
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/requests/active', {'request': null});
    session.loading = true;
    session.boot();                                                 // كما يفعل main()
    await openApp(t);
    await t.pump(const Duration(milliseconds: 100));
    await t.pump(const Duration(milliseconds: 100));
    await settle(t, 6);
    expect(text('تعذّر الاتصال بالخادم'), findsOneWidget);
    expect(text('المتابعة بحساب Google'), findsNothing);
    expect(Api.token, 'tok');                                      // الجلسة لم تُمسح
    expect(server.where('GET', '/api/me').length, 3);               // ثلاث محاولات
    up = true;
    await t.tap(find.byKey(const Key('retry')));
    await settle(t, 10);
    expect(session.loggedIn, true);
    expect(find.byKey(const Key('snap')), findsOneWidget);
    await closeApp(t);
  });
}

void introTests() {
  testWidgets('أول فتح: الرئيسية مباشرة بلا شرائح تعريف ولا شاشة دخول', (t) async {
    await setupApp(t, prefs: {'intro_seen': false});
    await openApp(t);
    expect(find.byKey(const Key('snap')), findsOneWidget);
    expect(find.byKey(const Key('intro_next')), findsNothing);
    expect(find.byKey(const Key('brand_logo')), findsNothing);
    await closeApp(t);
  });

  testWidgets('زائر: يتصفح الرئيسية والأسعار بلا حساب، و«طلباتي» تفتح الدخول، والإرسال يطلب الدخول', (t) async {
    await setupApp(t);
    server.json('GET', '/api/coverage', coverage());
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    await openApp(t);
    expect(find.byKey(const Key('snap')), findsOneWidget);
    expect(find.byKey(const Key('brand_logo')), findsNothing);
    await t.tap(find.byKey(const Key('nav_prices')));
    await settle(t);
    expect(text('المتابعة بحساب Google'), findsNothing);                        // الأسعار مفتوحة بلا دخول
    await t.tap(find.byKey(const Key('nav_orders')));
    await settle(t);
    expect(text('المتابعة بحساب Google'), findsOneWidget);
    await t.tap(find.byKey(const Key('login_close')));
    await settle(t);
    expect(find.byKey(const Key('nav_home')), findsOneWidget);
    expect(server.where('POST', '/api/requests'), isEmpty);
    await closeApp(t);
  });
}

void inAppSignInTests() {
  testWidgets('Google الأصلي (أندرويد): قائمة الحسابات ثم الرمز للخادم دون متصفح', (t) async {
    await setupApp(t);
    routesAfterLogin();
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false, 'googleNative': true});
    server.json('POST', '/api/auth/start', {'url': 'https://accounts.google.com/o?client_id=c1&nonce=n1&state=s1', 'handoff': 'h1'});
    server.json('POST', '/auth/google/callback', {'ok': true});
    server.json('GET', '/api/auth/poll', {'status': 'ok', 'token': 'tok-n'});
    Native.googleFn = (id, nonce) async => id == 'c1' && nonce == 'n1' ? {'id_token': 'jwt-1'} : null;
    await openLogin(t);
    await t.tap(text('المتابعة بحساب Google'));
    await settle(t, 12);
    expect(server.where('POST', '/auth/google/callback').single.$3, {'state': 's1', 'id_token': 'jwt-1'});
    expect(session.loggedIn, true);
    expect(launched, isEmpty);
    await closeApp(t);
  });

  testWidgets('آيفون: النافذة داخل التطبيق، وإغلاقها لا يتركه منتظراً', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': ['google'], 'dev': false});
    server.json('POST', '/api/auth/start', {'url': 'https://accounts.google.com/o?x=1', 'handoff': 'h2'});
    server.json('GET', '/api/auth/poll', {'status': 'pending'});
    Native.canSheetFn = () async => true;
    final opened = <String>[];
    Native.sheetFn = (u) async { opened.add(u); return false; };
    await openLogin(t);
    await t.tap(text('المتابعة بحساب Google'));
    await settle(t, 12);
    expect(opened.single, startsWith('https://accounts.google.com'));
    expect(server.where('POST', '/api/auth/start').single.$3['sheet'], true);
    expect(launched, isEmpty);
    expect(text('أكمل الدخول في المتصفح'), findsNothing);
    await closeApp(t);
  });
}
