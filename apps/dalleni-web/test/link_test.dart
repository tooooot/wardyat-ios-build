import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/link_bind.dart';
import 'package:fanni/ui/brand_splash.dart';
import 'package:fanni/api.dart';
import 'package:fanni/main.dart';
import 'package:fanni/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'helpers.dart';

void main() {
  final tok = 'a' * 32;

  testWidgets('رابط شخصي محفوظ: بعد الدخول يُربط الحساب به بلا رمز ثم يُمسح', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم ربط حسابك'});
    server.json('GET', '/api/me', me());
    await LinkBinder.init('/j/$tok');
    expect(LinkBinder.has, true);
    expect(await LinkBinder.flush(), 'تم ربط حسابك');
    expect(server.where('POST', '/api/link/bind').single.$3['path'], '/j/$tok');
    expect(LinkBinder.has, false);
    await LinkBinder.init(null);   // لا يعود من المحفوظ
    expect(LinkBinder.has, false);
  });

  testWidgets('استدعاءان متزامنان للربط يرسلان طلباً واحداً فقط', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم ربط حسابك'});
    server.json('GET', '/api/me', me());
    await LinkBinder.init('/j/$tok');
    final r = await Future.wait([LinkBinder.flush(), LinkBinder.flush(), LinkBinder.flush()]);
    expect(r.where((e) => e != null).length, 1);
    expect(server.where('POST', '/api/link/bind').length, 1);
  });

  testWidgets('إعادة تحميل الصفحة بنفس عنوان الدعوة بعد ربطها لا تربط ثانية', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم ربط حسابك'});
    server.json('GET', '/api/me', me());
    await LinkBinder.init('/j/$tok');
    await LinkBinder.flush();
    await LinkBinder.init('/j/$tok');
    expect(LinkBinder.has, false);
    await LinkBinder.flush();
    expect(server.where('POST', '/api/link/bind').length, 1);
  });

  testWidgets('الخادم يعيد الرابط المربوط كـ«رابط معلّق» حتى يكتمل التسجيل: لا ربط ثانٍ', (t) async {
    final u = {...me(), 'pendingLink': '/l/$tok'};
    await setupApp(t, user: u);
    server.json('POST', '/api/link/bind', {'ok': true, 'type': 'shop', 'setup': {'token': tok, 'key': 'k', 'type': 'shop', 'name': 'م'}});
    server.json('GET', '/api/me', u);
    await LinkBinder.init('/l/$tok');
    await LinkBinder.flush();
    final nav = GlobalKey<NavigatorState>();
    await LinkBinder.tick(nav, GlobalKey<ScaffoldMessengerState>());
    await LinkBinder.tick(nav, GlobalKey<ScaffoldMessengerState>());
    expect(server.where('POST', '/api/link/bind').length, 1);
    LinkBinder.setup = null;   // لا يتسرب الحال لاختبارات الجلسة الثابتة
    session.openStaff();
    session.net = null;
    session.preferCustomer = false;
  });

  testWidgets('المسجَّل ومعه رابط دعوة: شاشة انتظار بالشعار لا الرئيسية، وتزول بعد الربط', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم ربط حسابك'});
    server.json('GET', '/api/me', me());
    await LinkBinder.init('/l/$tok');
    expect(LinkBinder.waiting, true);
    await LinkBinder.flush();
    await t.pump(const Duration(milliseconds: 100));
    expect(LinkBinder.waiting, false);
    expect(find.byKey(const Key('splash_logo')), findsNothing);
  });

  testWidgets('رابط دعوة يصل والتطبيق يعمل: يُربط بلا إعادة تحميل وبطلب واحد', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم ربط حسابك'});
    server.json('GET', '/api/me', me());
    await LinkBinder.accept('/l/${'b' * 32}', GlobalKey<NavigatorState>(), GlobalKey<ScaffoldMessengerState>());
    await LinkBinder.accept('/l/${'b' * 32}', GlobalKey<NavigatorState>(), GlobalKey<ScaffoldMessengerState>());
    expect(server.where('POST', '/api/link/bind').length, 1);
    expect(LinkBinder.has, false);
  });

  testWidgets('شاشة الانتظار تعرض الشعار والرسالة', (t) async {
    await t.pumpWidget(const MaterialApp(home: BrandSplash(message: 'جارٍ تفعيل دعوتك…')));
    expect(find.byKey(const Key('splash_logo')), findsOneWidget);
    expect(find.byKey(const Key('splash_msg')), findsOneWidget);
  });

  testWidgets('شاشة الدخول لمن جاءته دعوة: تذكر من دعاه وبأي دور، وتبقى «جارٍ تفعيل دعوتك» حتى يكتمل الربط', (t) async {
    await setupApp(t);
    server.json('GET', '/api/auth/providers', {'providers': ['google', 'apple'], 'dev': false});
    server.json('GET', '/api/link/peek/$tok', {'by': 'مشرف الحي', 'typeName': 'محل'});
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم'});
    await LinkBinder.init('/l/$tok');
    expect(await LinkBinder.peek(), 'دعاك مشرف الحي لتنضم إلى معلم: محل');
    await LinkBinder.init('/j/$tok');
    expect(await LinkBinder.peek(), null, reason: 'غير روابط واتساب الشخصية: لا تعريف');
  });

  testWidgets('آيفون: هوية الدعوة من الحافظة بلمسة تُحفظ للربط ثم تُمسح من الحافظة', (t) async {
    await setupApp(t);
    String? clip = 'moallem_l_$tok';
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.getData') return <String, dynamic>{'text': clip};
      if (call.method == 'Clipboard.setData') { clip = (call.arguments as Map)['text'] as String?; return null; }
      return null;
    });
    addTearDown(() => t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
    await LinkBinder.init(null);
    expect(LinkBinder.has, false);
    expect(await LinkBinder.adoptClipboard(), true);
    expect(LinkBinder.has, true);
    expect(clip, '', reason: 'لا تبقى الهوية في الحافظة');
    expect(await LinkBinder.adoptClipboard(), false, reason: 'حافظة فارغة: لا شيء');
  });

  testWidgets('رابط غير صالح لا يُحفظ، والزائر غير المسجّل لا يُرسل شيئاً', (t) async {
    await setupApp(t);
    await LinkBinder.init('/x/abc');
    expect(LinkBinder.has, false);
    await LinkBinder.init('/i/$tok');
    expect(LinkBinder.has, true);
    expect(await LinkBinder.flush(), null);
    expect(server.where('POST', '/api/link/bind'), isEmpty);
    expect(LinkBinder.has, true, reason: 'يبقى محفوظاً حتى يسجّل الدخول');
  });

  testWidgets('رابط مرفوض من الخادم يُمسح ولا يتكرر', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'error': 'الرابط غير صالح'}, status: 404);
    await LinkBinder.init('/i/$tok');
    expect(await LinkBinder.flush(), null);
    expect(LinkBinder.has, false);
  });

  testWidgets('باركود المحل: لا يفرض دخولاً، ويُربط بعد الدخول بلا رمز', (t) async {
    await setupApp(t);
    await LinkBinder.init('/q/ABC123');
    expect(LinkBinder.has, true);
    expect(LinkBinder.invited, false);
    expect(await LinkBinder.flush(), isNull);                        // غير مسجّل: ينتظر
    expect(server.where('POST', '/api/link/bind'), isEmpty);
    session.user = me()['user'] as Map<String, dynamic>;
    Api.token = 't';
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'رُبطت بمحل النور'});
    server.json('GET', '/api/me', me());
    expect(await LinkBinder.flush(), 'رُبطت بمحل النور');
    expect(server.where('POST', '/api/link/bind').single.$3['path'], '/q/ABC123');
    expect(LinkBinder.has, false);
    session.user = null;
    Api.token = null;
  });

  testWidgets('مرجع تثبيت Play يحمل رمز الدعوة: يُحفظ رابطاً معلّقاً مرة واحدة بلا سؤال', (t) async {
    await setupApp(t);
    var calls = 0;
    Native.installReferrerFn = () async { calls++; return 'moallem_l_$tok'; };
    await LinkBinder.init(null);
    expect(LinkBinder.has, true);
    expect(LinkBinder.invited, true);
    await LinkBinder.init(null);   // قُرئ مرة واحدة فقط
    expect(calls, 1);
    Native.installReferrerFn = () async => '';
  });

  testWidgets('مرجع تثبيت بلا دعوة أو برمز تالف لا يعلّق شيئاً', (t) async {
    await setupApp(t);
    Native.installReferrerFn = () async => 'utm_source=google-play&utm_medium=organic';
    await LinkBinder.init(null);
    expect(LinkBinder.has, false);
    Native.installReferrerFn = () async => '';
  });

  testWidgets('ربط مؤجّل: سؤال «هل أنت فلان؟» ثم تأكيد يستلم الرمز ويعلّقه للربط، و«لست أنا» لا يربط', (t) async {
    await setupApp(t, user: me());
    LinkBinder.resetDeferred();
    Native.deviceFpFn = () async => {'plat': 'android', 'model': 'SM-S928B', 'os': '14', 'scr': '412x915@2.6', 'lang': 'ar-SA', 'tz': 'Asia/Riyadh'};
    server.json('POST', '/api/link/match', {'matches': [{'mid': 'm1', 'name': 'رقمي Stc', 'type': 'supervisor'}]});
    server.json('POST', '/api/link/claim', {'token': tok});
    final key = GlobalKey<NavigatorState>();
    await t.pumpWidget(MaterialApp(navigatorKey: key, home: const Scaffold(body: SizedBox())));
    final f = LinkBinder.deferred(key);
    await t.pumpAndSettle();
    expect(find.text('هل أنت رقمي Stc؟'), findsOneWidget);
    expect(server.where('POST', '/api/link/claim'), isEmpty, reason: 'لا رمز قبل التأكيد');
    await t.tap(find.byKey(const Key('dl_yes_m1')));
    await t.pumpAndSettle();
    expect(await f, true);
    expect(server.where('POST', '/api/link/match').single.$3['fp']['model'], 'SM-S928B');
    expect(server.where('POST', '/api/link/claim').single.$3, {'mid': 'm1'});
    expect(LinkBinder.has, true);
    // «لست أنا»
    await LinkBinder.init(null);
    LinkBinder.resetDeferred();
    final g = LinkBinder.deferred(key);
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('dl_no')));
    await t.pumpAndSettle();
    expect(await g, false);
    Native.deviceFpFn = () async => {};
  });

  test('ربط محل بحساب المدير: يفتح على صفحة المحل مرة، ويبقى للمدير لوحته بعدها', () {
    session.net = {'shop': {'token': 't'}, 'owner': true};
    session.tryLabel = null;
    session.preferCustomer = false;
    expect(session.partnerShop, isFalse);            // المدير يبدأ بلوحته عادةً
    session.openPartner(shop: true);                 // وقد ربط للتوّ دعوة محل
    expect(session.partnerShop, isTrue);
    session.openStaff();                             // يعود إلى لوحته من القائمة
    expect(session.partnerShop, isFalse);
    session.net = null;
    session.preferCustomer = false;
  });

  testWidgets('دخول موحّد: الخادم ربط الدعوة مع الدخول، فتُعتمد النتيجة ولا يُرسل طلب ربط ثانٍ', (t) async {
    await setupApp(t, user: me());
    final k = 'c' * 32;
    await LinkBinder.init('/l/$k');
    expect(LinkBinder.inviteForLogin, '/l/$k');
    await LinkBinder.adopt({'ok': true, 'type': 'worker', 'setup': {'token': k, 'key': 'x', 'type': 'worker', 'name': 'فني', 'by': 'محل'}});
    expect(LinkBinder.has, false);
    expect(LinkBinder.setup, isNotNull);
    expect(await LinkBinder.flush(), null);
    expect(server.where('POST', '/api/link/bind').length, 0);
    LinkBinder.setup = null; LinkBinder.afterLogin();
    session.openStaff(); session.net = null; session.preferCustomer = false;
  });

  testWidgets('دخول موحّد فاشل الربط: يبقى الرابط محفوظاً فيُعاد الربط ويظهر السبب كالمعتاد', (t) async {
    await setupApp(t, user: me());
    final k = 'd' * 32;
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم ربط حسابك'});
    server.json('GET', '/api/me', me());
    await LinkBinder.init('/l/$k');
    await LinkBinder.adopt({'ok': false, 'error': 'هذا الرابط مربوط بحساب آخر'});
    expect(LinkBinder.has, true);
    expect(await LinkBinder.flush(), 'تم ربط حسابك');
    expect(server.where('POST', '/api/link/bind').length, 1);
  });

  testWidgets('باركود المحل لا يُرسل مع طلب الدخول', (t) async {
    await setupApp(t, user: me());
    await LinkBinder.init('/q/AB12');
    expect(LinkBinder.inviteForLogin, null);
    await LinkBinder.init(null);
  });
}
