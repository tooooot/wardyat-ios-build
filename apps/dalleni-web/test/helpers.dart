import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:fanni/api.dart';
import 'package:fanni/main.dart';
import 'package:fanni/ui/login.dart' show needLogin;
import 'package:fanni/ui/dmap.dart';
import 'package:fanni/ui/location.dart';
import 'package:fanni/realtime.dart';
import 'package:fanni/rt_stub.dart' as rts;
import 'package:latlong2/latlong.dart';

/// خادم وهمي: يسجّل كل نداء ويردّ بحسب مسار مسجَّل (أطول بادئة أولاً).
class FakeServer {
  final Map<String, Object? Function(http.Request)> _routes = {};
  final List<(String, String, Map<String, dynamic>)> calls = [];
  final List<String> urls = [];

  void on(String method, String path, Object? Function(http.Request) h) => _routes['$method $path'] = h;
  void json(String method, String path, Object? body, {int status = 200}) => on(method, path, (_) => (status, body));

  Iterable<(String, String, Map<String, dynamic>)> where(String method, String path) => calls.where((c) => c.$1 == method && c.$2 == path);

  Future<http.Response> handle(http.Request r) async {
    final method = r.method; final path = r.url.path;
    Map<String, dynamic> body = {};
    try { if (r.body.isNotEmpty) body = jsonDecode(r.body) as Map<String, dynamic>; } catch (_) {}
    calls.add((method, path, body));
    urls.add('$method ${r.url.path}${r.url.hasQuery ? '?${r.url.query}' : ''}');
    final keys = _routes.keys.where((k) => k.startsWith('$method ') && path.startsWith(k.substring(method.length + 1))).toList()..sort((a, b) => b.length.compareTo(a.length));
    if (keys.isEmpty) return http.Response(jsonEncode({'error': 'لا مسار: $method $path'}), 404, headers: {'content-type': 'application/json; charset=utf-8'});
    final out = _routes[keys.first]!(r);
    if (out is (int, Object?) && out.$1 == -1) throw http.ClientException('انقطاع الشبكة');   // محاكاة انقطاع
    int status = 200; Object? payload = out;
    if (out is (int, Object?)) { status = out.$1; payload = out.$2; }
    return http.Response(jsonEncode(payload), status, headers: {'content-type': 'application/json; charset=utf-8'});
  }
}

Map<String, dynamic> coverage({int free = 0, int busy = 0, bool serviceable = true, int today = 0, int interested = 0, List<Map<String, dynamic>> techs = const []}) => {
      'technicians': techs, 'free': free, 'busy': busy, 'covered': free > 0, 'areaOpen': serviceable, 'serviceable': serviceable,
      'interested': interested, 'registeredShops': 0, 'reachableShops': 3, 'activity': {'requestsToday': today, 'workers': techs.length, 'shops': 3},
    };

Map<String, dynamic> me({String role = 'customer', bool hasPhone = true, Map<String, dynamic>? staff, Map<String, dynamic>? worker}) => {
      'user': {'id': 'u1', 'phone': hasPhone ? '966500000001' : null, 'role': role, 'name': 'سعد', 'hasPhone': hasPhone, 'staff': staff},
      'worker': worker,
    };

Map<String, dynamic> worker({bool verified = true, bool online = false, int jobs = 0}) => {
      'id': 'w1', 'name': 'وليد', 'craft': 'plumbing', 'online': online, 'verified': verified, 'claimed': true, 'slug': 'walid', 'rating': 0, 'ratingCount': 0,
      'jobs': jobs, 'photo': null, 'shopName': null, 'pageUrl': 'https://moallem.wardyat.net/w/walid',
    };

Map<String, dynamic> request({String status = 'searching', String craft = 'ac', int contacted = 3, int delivered = 2, List offers = const [], List nominated = const [], Map<String, dynamic>? w, bool reviewed = false, Object? price}) => {
      'id': 'q1', 'craft': craft, 'desc': 'المكيف لا يبرد', 'lat': 21.5433, 'lng': 39.1728, 'path': 'whatsapp', 'status': status,
      'createdAt': DateTime.now().millisecondsSinceEpoch - 300000, 'deadline': DateTime.now().millisecondsSinceEpoch + 3000000,
      'offers': offers, 'nominated': nominated, 'events': [{'text': 'استُلم الطلب'}], 'price': price, 'reviewed': reviewed, 'searchingShops': contacted,
      'progress': {'contacted': contacted, 'delivered': delivered, 'windowEndsAt': DateTime.now().millisecondsSinceEpoch + 25 * 60000, 'declined': 0},
      'worker': w,
    };

late FakeServer server;
final List<String> launched = [];

/// يجهّز بيئة الاختبار: خادم وهمي، جلسة، خريطة بلا بلاطات، مشغّل روابط وهمي، شاشة جوال.
Future<void> setupApp(WidgetTester tester, {Map<String, dynamic>? user, bool staffMode = false, bool workerMode = false, bool launcherWorks = true, Map<String, Object> prefs = const {}, LatLng? location, double height = 1500}) async {
  TestWidgetsFlutterBinding.ensureInitialized();
  await loadFonts();
  SharedPreferences.setMockInitialValues({'lang_asked': true, 'intro_seen': true, 'tour_customer': true, 'tour_worker': true, 'tour_staff': true, ...Map<String, Object>.from(prefs)});
  mapTilesEnabled = false;
  currentLocation = () async => location;   // الافتراضي: الإذن مرفوض/غير متاح
  server = FakeServer();
  setupRealtime();
  server.json('POST', '/api/stream/ticket', {'ticket': 't1'});
  server.json('GET', '/api/catalog', catalogJson());
  Api.client = MockClient(server.handle);
  Api.token = null;
  Api.clearCache();
  launched.clear();
  TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/url_launcher'), (call) async {
    if (call.method == 'launch') {
      if (!launcherWorks) throw PlatformException(code: 'ACTIVITY_NOT_FOUND');
      launched.add((call.arguments as Map)['url'] as String);
      return true;
    }
    return true;
  });
  tester.view.physicalSize = Size(390 * 3, height * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(() { tester.view.resetPhysicalSize(); tester.view.resetDevicePixelRatio(); });
  session.loading = false;
  session.offline = false;
  session.user = user == null ? null : Map<String, dynamic>.from(user['user']);
  session.worker = user?['worker'] == null ? null : Map<String, dynamic>.from(user!['worker']);
  session.staffMode = staffMode;
  session.workerMode = workerMode;
  if (user != null) { Api.token = 'tok'; Realtime.start(); }   // كما يفعل boot() عند وجود جلسة
}

/// يعرض التطبيق ويُجري عدة إطارات (لا نستخدم pumpAndSettle: الرادار والمؤقتات لا تنتهي).
Future<void> openApp(WidgetTester tester) async {
  await tester.pumpWidget(const DalleniApp());
  await settle(tester);
}

/// الزائر يرى الرئيسية؛ الدخول يُفتح من «طلباتي»
Future<void> openLogin(WidgetTester tester) async {
  await openApp(tester);
  // الزائر في الواجهة الجديدة: أي زر يحتاج حساباً يرسل {type:'login'} فيستدعي needLogin
  needLogin(navKey.currentContext!);
  await settle(tester);
}

Future<void> settle(WidgetTester tester, [int frames = 16]) async {
  for (var i = 0; i < frames; i++) { await tester.pump(const Duration(milliseconds: 120)); }
}

/// يفكّك الشاشة لتُلغى كل المؤقتات قبل نهاية الاختبار.
Future<void> closeApp(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox());
  await tester.pump(const Duration(milliseconds: 50));
}

Finder text(String t) => find.textContaining(t);

bool _fontsLoaded = false;
/// يحمّل خط Tajawal الحقيقي: بدونه يستخدم الاختبار خطاً عريضاً يسبّب فيضاناً وهمياً.
Future<void> loadFonts() async {
  if (_fontsLoaded) return;
  final loader = FontLoader('Tajawal');
  for (final f in ['Regular', 'Bold', 'ExtraBold']) {
    loader.addFont(Future.value(ByteData.view(File('assets/fonts/Tajawal-$f.ttf').readAsBytesSync().buffer)));
  }
  await loader.load();
  _fontsLoaded = true;
}

class FakeHandle implements rts.RtHandle {
  bool closed = false;
  @override
  void close() => closed = true;
}

/// يعترض اتصال الدفع: يسجّل الروابط ويتيح دفع أحداث الخادم يدوياً.
class FakeRt {
  final List<String> urls = [];
  final List<FakeHandle> handles = [];
  void Function(String, String)? onEvent;
  void Function()? onOpen;
  void Function()? onError;
  int beeps = 0, vibes = 0;
  bool? awake;
}

late FakeRt rtFake;

void setupRealtime() {
  Realtime.stop();
  rtFake = FakeRt();
  Realtime.retry = const Duration(milliseconds: 100);
  Realtime.opener = (url, onEvent, onOpen, onError) {
    rtFake.urls.add(url);
    rtFake.onEvent = onEvent;
    rtFake.onOpen = onOpen;
    rtFake.onError = onError;
    final h = FakeHandle();
    rtFake.handles.add(h);
    return h;
  };
  Realtime.beepFn = () async => rtFake.beeps++;
  Realtime.vibrateFn = () => rtFake.vibes++;
  Realtime.wakeFn = (v) => rtFake.awake = v;
}

/// قائمة خدمات تجريبية: لكل حرفة ثماني خدمات بأسعار 50..120
Map<String, dynamic> catalogJson() => {
      'catalog': {
        for (final c in ['ac', 'plumbing', 'electric', 'paint', 'carpentry', 'other'])
          c: [
            {'id': '${c}_check', 'icon': '🔍', 'name': 'فحص', 'price': 50},
            {'id': '${c}_clean', 'icon': '🧼', 'name': 'تنظيف', 'price': 80},
            {'id': '${c}_gas', 'icon': '❄️', 'name': 'فريون', 'price': 150},
            for (var i = 3; i < 8; i++) {'id': '${c}_s$i', 'icon': '🔧', 'name': 'خدمة$i', 'price': 60 + i * 10},
          ]
      }
    };

/// يفتح «المزيد» على بطاقة الشخص ليظهر ما تحته من أزرار (لا يفعل شيئاً إن كان مفتوحاً)
Future<void> openMore(WidgetTester t, String id) async {
  if (find.byKey(Key('more_panel_$id')).evaluate().isNotEmpty) return;
  final b = find.byKey(Key('more_$id'));
  if (b.evaluate().isEmpty) return;
  await t.ensureVisible(b);
  await t.tap(b);
  await t.pump(const Duration(milliseconds: 300));
}

/// يجيب «نعم، أرسلتها» على سؤال التأكيد بعد فتح واتساب (لا يفعل شيئاً إن لم يظهر)
Future<void> yesSent(WidgetTester t) async {
  final b = find.byKey(const Key('sent_yes'));
  if (b.evaluate().isEmpty) return;
  await t.tap(b);
  await settle(t, 4);
}
