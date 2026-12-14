// الربط من دعوة الواتساب، وصفحة المحل والمشرف، والإضافة والإرسال
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:fanni/main.dart';
import 'package:fanni/native.dart';
import 'package:fanni/ui/link_bind.dart';
import 'package:fanni/ui/net/add_people.dart';
import 'package:fanni/ui/net/setup.dart';
import 'package:fanni/ui/net/team_build.dart';
import 'package:fanni/ui/net/supervisor_money.dart';
import 'package:fanni/ui/net/tree_all.dart';
import 'package:fanni/ui/net/shop_home.dart';
import 'package:fanni/ui/send_invite.dart';
import 'package:fanni/ui/net/pay_to.dart';
import 'package:fanni/ui/net/supervisor_money.dart';
import 'package:fanni/ui/net/add_supervisor.dart';
import 'package:fanni/ui/net/people_list.dart';
import 'package:fanni/ui/net/person_card.dart';
import 'package:fanni/ui/net/shop_more.dart';
import 'package:fanni/ui/net/est_home.dart';
import 'package:fanni/ui/net/network_admin.dart';
import 'package:fanni/ui/net/areas.dart';
import 'package:fanni/ui/net/add_customers.dart';
import 'helpers.dart';

final tok = 'a' * 32;

Map<String, dynamic> net({bool shop = true, bool supervisor = false}) => {
      'shop': shop ? {'token': 'p1', 'id': 'p1', 'name': 'محل الأمانة'} : null,
      'est': null,
      'supervisor': supervisor ? {'id': 's1', 'name': 'سعد', 'shopLink': 'x', 'income': {'total': 14, 'orders': 7, 'perOrder': 2}} : null,
      'owner': false,
    };

Map<String, dynamic> state({List<Map<String, dynamic>> workers = const []}) => {'workers': workers, 'money': {'accrued': 35, 'paid': 0, 'held': 0, 'jobs': 7}, 'qr': {'link': 'https://x/q'}, 'share': 'https://wa.me/?text=x'};

void shopRoutes({List<Map<String, dynamic>> workers = const [], List<Map<String, dynamic>> tickets = const []}) {
  server.json('GET', '/api/partner/p1/state', state(workers: workers));
  server.json('GET', '/api/partner/p1/tickets', {'items': tickets, 'team': []});
}

void main() {
  test('لصق القائمة: الاسم قبل الرقم أو بعده، وبالأرقام العربية', () {
    expect(parsePeople('أبو أحمد ٠٥٥٥١٢٣٤٥٦\n0501234567 محل النور\nسطر بلا رقم'), [
      {'name': 'أبو أحمد', 'phone': '0555123456'},
      {'name': 'محل النور', 'phone': '0501234567'},
    ]);
  });

  testWidgets('الإقلاع من رابط دعوة لغير المسجّل يفتح صفحة الدخول', (t) async {
    await setupApp(t);
    await LinkBinder.init('/l/$tok');
    await t.pumpWidget(const DalleniApp());
    LinkBinder.start(navKey, msgKey);
    await t.pump(const Duration(milliseconds: 500));
    await t.pump(const Duration(seconds: 1));
    expect(find.byKey(const Key('login_close')), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('دعوة /l/ تنقصها بيانات: يربط ثم يفتح صفحة الإكمال', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'type': 'shop', 'setup': {'token': tok, 'key': 'k1', 'type': 'shop', 'name': 'محل الأمانة', 'by': 'سعد'}});
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/me/network', net(shop: false));
    await LinkBinder.init('/l/$tok');
    expect(LinkBinder.has, true);
    expect(await LinkBinder.flush(), '');
    expect(server.where('POST', '/api/link/bind').single.$3['path'], '/l/$tok');
    expect(LinkBinder.setup?['type'], 'shop');
    LinkBinder.setup = null;
  });

  testWidgets('المشرف بعد ربط دعوته يفتح على لوحته فوراً', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'type': 'supervisor', 'message': 'صرت مشرف منطقة'});
    server.json('GET', '/api/me', me(staff: {'role': 'area', 'roleName': 'مشرف منطقة'}));
    server.json('GET', '/api/me/network', net(shop: false, supervisor: true));
    expect(session.staffMode, false);
    await LinkBinder.init('/l/$tok');
    expect(await LinkBinder.flush(), 'صرت مشرف منطقة');
    expect(session.staffMode, true);
    expect(session.partnerShop, false);
    session.net = null;
  });

  testWidgets('رفض ربط دعوة /l/ يظهر سببه', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'error': 'هذا الرابط مربوط بحساب آخر'}, status: 409);
    await LinkBinder.init('/l/$tok');
    expect(await LinkBinder.flush(), 'هذا الرابط مربوط بحساب آخر');
    expect(LinkBinder.has, false);
  });

  testWidgets('إعداد المحل: تخصصات ثم موقع ثم إرسال بالمفتاح', (t) async {
    await setupApp(t, user: me(), location: const LatLng(21.54, 39.17));
    server.json('POST', '/api/link/setup/$tok', {'go': '/p/x'});
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/me/network', net());
    await t.pumpWidget(MaterialApp(home: InviteSetupScreen(setup: {'token': tok, 'key': 'k1', 'type': 'shop', 'name': 'محل', 'by': 'سعد'})));
    await t.tap(find.byKey(const Key('craft_ac')));
    await t.pump();
    await t.tap(find.byKey(const Key('setup_next')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('use_my_location')));
    await t.pump();
    await t.ensureVisible(find.byKey(const Key('setup_send')));
    await t.tap(find.byKey(const Key('setup_send')));
    await t.pumpAndSettle();
    final c = server.where('POST', '/api/link/setup/$tok').single.$3;
    expect(c['key'], 'k1');
    expect(c['crafts'], ['ac']);
    expect(c['lat'], 21.54);
    expect(find.byKey(const Key('setup_done')), findsOneWidget);
  });

  testWidgets('إعداد الفني: حرفة بلمسة ثم موقع ثم إنهاء', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/setup/$tok', {'done': true, 'waiting': null});
    server.json('GET', '/api/me', me(role: 'worker', worker: worker()));
    server.json('GET', '/api/me/network', net(shop: false));
    await t.pumpWidget(MaterialApp(home: InviteSetupScreen(setup: {'token': tok, 'key': 'k2', 'type': 'worker', 'name': 'سالم', 'by': 'محل الأمانة'})));
    await t.tap(find.byKey(const Key('craft_ac')));
    await t.pumpAndSettle();
    expect(find.text('من صاحب إقامتك؟'), findsNothing);               // خطوتان فقط
    await t.ensureVisible(find.byKey(const Key('setup_send')));
    await t.tap(find.byKey(const Key('setup_send')));
    await t.pumpAndSettle();
    final c = server.where('POST', '/api/link/setup/$tok').single.$3;
    expect(c['craft'], 'ac');
    expect(c.containsKey('estName'), false);
    session.preferCustomer = false;
  });

  testWidgets('إعداد الفني بحرفة معروفة من المحل: خطوة الموقع فقط، ولا صفحة «اكتمل» (2026-12-11)', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/setup/$tok', {'done': true, 'waiting': null});
    server.json('GET', '/api/me', me(role: 'worker', worker: worker()));
    server.json('GET', '/api/me/network', net(shop: false));
    await t.pumpWidget(MaterialApp(home: Scaffold(body: Builder(builder: (c) => TextButton(key: const Key('go'), onPressed: () => Navigator.of(c).push(MaterialPageRoute<void>(builder: (_) => InviteSetupScreen(setup: {'token': tok, 'key': 'k3', 'type': 'worker', 'name': 'فرح', 'by': 'ريموش', 'crafts': ['ac']}))), child: const Text('x'))))));
    await t.tap(find.byKey(const Key('go')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('craft_ac')), findsNothing, reason: 'الحرفة معروفة');
    await t.ensureVisible(find.byKey(const Key('setup_send')));
    await t.tap(find.byKey(const Key('setup_send')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/link/setup/$tok').single.$3['craft'], 'ac');
    expect(find.byKey(const Key('setup_done')), findsNothing, reason: 'يعود للرئيسية مباشرة');
    expect(find.byKey(const Key('go')), findsOneWidget);
    session.preferCustomer = false;
  });

  testWidgets('صاحب المحل يفتح على صفحته بتبويباتها، والمهمة البارزة قبول الفني', (t) async {
    await setupApp(t, user: me());
    session.net = net();
    session.preferCustomer = false;
    shopRoutes(workers: [{'id': 'w9', 'name': 'نادر', 'craft': 'سباكة', 'verified': false, 'claimed': true}]);
    server.json('POST', '/api/partner/p1/workers/w9/approve', {'ok': true});
    await t.pumpWidget(const DalleniApp());
    await t.pump(const Duration(milliseconds: 300));
    expect(find.byType(ShopHome), findsOneWidget);
    for (final s in ['اليوم', 'فريقي', 'عمولاتي', 'المزيد']) {
      expect(find.text(s), findsWidgets);
    }
    expect(find.text('حيّي (مشرف)'), findsNothing);
    await t.tap(find.byKey(const Key('task_pending')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('approve_worker')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/partner/p1/workers/w9/approve'), hasLength(1));
    await t.pumpWidget(const SizedBox());
    session.net = null;
  });

  testWidgets('المشرف صاحب المحل: صفحة واحدة بقسمين، ودخله ظاهر', (t) async {
    await setupApp(t, user: me(staff: {'role': 'area', 'roleName': 'مشرف منطقة'}), staffMode: true);
    session.net = net(supervisor: true);
    session.preferCustomer = false;
    shopRoutes();
    server.json('GET', '/api/me/network', net(supervisor: true));
    server.json('GET', '/api/admin/invites', {'items': [{'id': 'v1', 'type': 'shop', 'name': 'محل النور', 'phone': '966555000001', 'status': 'sent', 'wa': 'https://wa.me/966555000001'}]});
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': ['لم يرد'], 'items': [{'id': 'v1', 'name': 'محل النور', 'phone': '966555000001', 'state': 'sent', 'inviteId': 'v1', 'wa': 'https://wa.me/966555000001', 'stage': 'sent', 'since': 1, 'reason': null, 'next': null, 'log': [], 'candidates': []}]});
    await t.pumpWidget(const DalleniApp());
    await t.pump(const Duration(milliseconds: 300));
    expect(find.byType(ShopHome), findsOneWidget);
    await t.pumpAndSettle();
    expect(find.byKey(const Key('hood_shops_title')), findsOneWidget);       // المشرف يفتح على «حيّي» مباشرة، ومحلاته بطاقات في «اليوم»
    await t.scrollUntilVisible(find.byKey(const Key('person_inv_v1')), 300, scrollable: find.byType(Scrollable).first);
    expect(find.byKey(const Key('person_inv_v1')), findsOneWidget);
    await t.tap(find.text('حيّي (مشرف)'));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.textContaining('دخلك من الحي: 14'), 300, scrollable: find.byType(Scrollable).first);
    expect(find.textContaining('دخلك من الحي: 14'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
    session.net = null;
  });

  testWidgets('المشرف صاحب المحل: بطاقات «حيّي» تُضغط وتفتح وجهتها (الرحلة، إضافة المحل، متابعة المحلات)', (t) async {
    await setupApp(t, user: me(staff: {'role': 'area', 'roleName': 'مشرف منطقة'}), staffMode: true);
    session.net = net(supervisor: true);
    session.preferCustomer = false;
    shopRoutes();
    server.json('GET', '/api/me/network', net(supervisor: true));
    server.json('GET', '/api/admin/invites', {'items': []});
    server.json('GET', '/api/admin/actions', {'cards': [
      {'key': 'journey', 'icon': 'flag', 'title': 'أكمل رحلتك: أضف محلاتك', 'count': 3, 'go': 'journey', 'sev': 'warn', 'tops': ['0 من 3']},
      {'key': 'newshop', 'icon': 'storefront', 'title': 'أضف محلاً', 'count': 0, 'go': 'addshop', 'sev': 'info', 'tops': ['باسمه وجواله']},
      {'key': 'inv_stalled', 'icon': 'hourglass_bottom', 'title': 'دعوات لم ترتبط', 'count': 1, 'go': 'follow', 'sev': 'warn', 'tops': ['محل النور']},
    ]});
    server.json('GET', '/api/admin/journey', {'goal': 3, 'added': 0, 'sent': 0, 'linked': 0, 'unsent': [], 'suggest': [
      {'shopId': 'sf1', 'name': 'مركز شموع للسباكة', 'craft': 'سباكة', 'district': 'dppm8zo', 'districtName': 'مدينة رابغ'}], 'done': false});
    server.json('GET', '/api/admin/people/shop', {'role': 'shop', 'reasons': [], 'items': []});
    await t.pumpWidget(const DalleniApp());
    await t.pump(const Duration(milliseconds: 300));
    await t.tap(find.text('حيّي (مشرف)'));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('act_journey')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('supervisor_journey')), findsOneWidget);          // لم تعد «غير قابلة للضغط»
    expect(find.textContaining('مركز شموع للسباكة'), findsWidgets);                // والمقترح من خريطة حيّه ظاهر
    await t.tap(find.byKey(const Key('jr_later')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('act_newshop')));
    await t.pumpAndSettle();
    expect(find.text('أضف محلات'), findsOneWidget);
    await t.pageBack();
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('act_inv_stalled')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('role_shop')), findsOneWidget);
    await t.pumpWidget(const SizedBox());
    session.net = null;
  });

  testWidgets('الإضافة من جهات الاتصال ثم الإرسال بالواتساب وتعليمه مرسلاً', (t) async {
    await setupApp(t, user: me());
    Native.pickContactFn = () async => {'name': 'ماجد', 'phone': '0555111002'};
    var added = false;
    server.on('GET', '/api/partner/p1/invites', (_) => {'items': added ? [{'id': 'v7', 'type': 'worker', 'name': 'ماجد', 'phone': '966555111002', 'status': 'new', 'wa': 'https://wa.me/966555111002?text=hi'}] : []});
    server.on('POST', '/api/partner/p1/invites', (_) {
      added = true;
      return {'added': [], 'failed': []};
    });
    server.json('POST', '/api/partner/p1/invites/v7/sent', {'ok': true});
    await t.pumpWidget(MaterialApp(home: AddPeopleScreen(title: 'أضف فنيين', listPath: '/api/partner/p1/invites', addPath: '/api/partner/p1/invites', sentPath: (id) => '/api/partner/p1/invites/$id/sent')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('np_contacts')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('np_add')));
    await t.pumpAndSettle();
    final post = server.where('POST', '/api/partner/p1/invites').first.$3;
    expect((post['items'] as List).single['phone'], '0555111002');
    await t.tap(find.byKey(const Key('wa_v7')));
    await t.pumpAndSettle();
    expect(launched.single, contains('wa.me/966555111002'));
    await yesSent(t);
    expect(server.where('POST', '/api/partner/p1/invites/v7/sent'), hasLength(1));
  });

  testWidgets('المدير: يضيف مشرفاً، ومشرف المنطقة لا يرى إلا المحلات', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/invites', {'canAdd': [{'type': 'supervisor'}, {'type': 'shop'}], 'items': [], 'ests': [], 'errors': [{'id': 'k1', 'kindName': 'رابط استُخدم بحساب آخر', 'name': 'محل', 'message': 'x'}]});
    await t.pumpWidget(const MaterialApp(home: NetworkAdminScreen()));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('add_supervisor')), findsOneWidget);
    expect(find.textContaining('رابط استُخدم'), findsOneWidget);
    server.json('GET', '/api/admin/invites', {'canAdd': [{'type': 'shop'}], 'items': [], 'ests': [], 'errors': []});
    await t.pumpWidget(const SizedBox());
    await t.pumpWidget(const MaterialApp(home: NetworkAdminScreen()));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('add_supervisor')), findsNothing);
    expect(find.byKey(const Key('add_shop')), findsOneWidget);
  });

  testWidgets('المناطق: البطاقة تفتح أكبر محلات الحي، والواتساب يجهّز الدعوة ويرسلها بيده', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/areas', {'total': 21, 'covered': 3, 'closed': 3, 'best': {'id': 'd9', 'name': 'الصفا', 'reachable': 10}, 'items': []});
    server.json('GET', '/api/admin/areas/d9', {'district': {'id': 'd9', 'name': 'الصفا'}, 'type': 'supervisor', 'supervisor': null, 'items': [
      {'shopId': 's1', 'name': 'مؤسسة التبريد', 'craft': 'تكييف', 'rating': 4.6, 'reviews': 212, 'phone': '966555000002', 'mapUrl': null, 'partner': false, 'invite': null},
      {'shopId': 's2', 'name': 'محل بلا جوال', 'craft': 'تكييف', 'rating': null, 'reviews': 0, 'phone': null, 'mapUrl': null, 'partner': false, 'invite': null},
    ]});
    server.json('POST', '/api/admin/areas/d9/invite', {'invite': {'id': 'v5', 'status': 'new', 'wa': 'https://wa.me/966555000002?text=x'}});
    server.json('POST', '/api/admin/invites/v5/sent', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: AreasBanner()))));
    await t.pumpAndSettle();
    expect(find.textContaining('3 من 21'), findsOneWidget);
    await t.tap(find.byKey(const Key('areas_best')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('invite_s2')), findsNothing);
    await t.tap(find.byKey(const Key('invite_s1')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/areas/d9/invite').single.$3['shopId'], 's1');
    expect(launched.single, contains('wa.me/966555000002'));
    await yesSent(t);
    expect(server.where('POST', '/api/admin/invites/v5/sent'), hasLength(1));
  });

  testWidgets('أضف عملاءك: رسالة باسم المحل برابطه إلى رقم بصيغة واتساب', (t) async {
    await setupApp(t, user: me());
    expect(waNumber('055 512 3456'), '966555123456');
    Native.pickContactFn = () async => {'name': 'أبو خالد', 'phone': '0555123456'};
    await t.pumpWidget(const MaterialApp(home: AddCustomersScreen(shopName: 'محل الأمانة', link: 'https://x/q')));
    await t.tap(find.byKey(const Key('cu_contacts')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('cu_wa_0555123456')));
    await t.pumpAndSettle();
    await yesSent(t);
    expect(launched.single, startsWith('https://wa.me/966555123456?text='));
    expect(Uri.decodeComponent(launched.single), contains('محل الأمانة'));
    expect(find.byIcon(Icons.check_circle), findsOneWidget);
  });

  testWidgets('طلب محوَّل للمحل: يظهر في «اليوم» ويرشّح من فريقه داخل التطبيق', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/partner/p1/state', {...state(workers: [{'id': 'w1', 'name': 'نادر', 'craft': 'سباكة', 'phone': '966555020202', 'verified': true, 'claimed': true}]), 'openRequests': [{'craft': 'سباكة', 'km': 1.2, 'minutesLeft': 9, 'ref': 'r1', 'desc': 'تسريب'}]});
    server.json('GET', '/api/partner/p1/tickets', {'items': [], 'team': []});
    server.json('POST', '/api/partner/p1/referrals/r1', {'ok': true, 'name': 'نادر'});
    await t.pumpWidget(const MaterialApp(home: ShopHome(viewToken: 'p1', viewName: 'محل الأمانة')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('open_r1')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('nom_w1')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/partner/p1/referrals/r1').single.$3, {'name': 'نادر', 'phone': '966555020202', 'eta': 30});
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('فريق المحل: دعوة الفني بطاقة متابعة (المرحلة والرابط والفيديو والاتصال والحذف)، لا قائمة وواتساب فقط', (t) async {
    await setupApp(t, user: me());
    shopRoutes();
    final shared = <String>[];
    Native.shareFileFn = (asset, text, phone) async { shared.add('$asset|$phone'); return true; };
    server.json('GET', '/api/partner/p1/people', {'role': 'worker', 'reasons': ['لم يرد'], 'items': [
      {'id': 'w9', 'name': 'فني النور', 'phone': '966555000333', 'state': 'sent', 'inviteId': 'w9', 'wa': 'https://wa.me/966555000333?text=x', 'stage': 'sent', 'since': 1, 'reason': null, 'next': null, 'log': [], 'candidates': []},
    ]});
    server.json('POST', '/api/partner/p1/invites/w9/sent', {'ok': true});
    server.json('POST', '/api/partner/p1/invites/w9/follow', {'ok': true});
    server.json('POST', '/api/partner/p1/invites/w9/delete', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: ShopHome(viewToken: 'p1', viewName: 'محل الأمانة')));
    await t.pumpAndSettle();
    await t.tap(find.text('فريقي'));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('team_invites_title')), findsOneWidget);
    expect(find.byKey(const Key('bar_w9')), findsOneWidget);                  // مرحلته على البطاقة
    await t.tap(find.byKey(const Key('next_w9')));                            // «أعد إرسال الرابط» لمن فقده
    await t.pumpAndSettle();
    expect(launched.last, startsWith('https://wa.me/966555000333'));
    await yesSent(t);
    expect(server.where('POST', '/api/partner/p1/invites/w9/sent'), hasLength(1));
    await openMore(t, 'w9');
    await t.tap(find.byKey(const Key('vid_w9')));                             // وفيديو المهام وحده
    await t.pumpAndSettle();
    expect(shared, ['v/guide-tech.mp4|966555000333']);
    await yesSent(t);
    await openMore(t, 'w9');
    await t.tap(find.byKey(const Key('del_w9')));
    await t.pumpAndSettle();
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/partner/p1/invites/w9/delete'), hasLength(1));
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('إضافة الفني: بعد الإضافة تظهر بطاقة متابعته في الشاشة نفسها بدل قائمة وواتساب', (t) async {
    await setupApp(t, user: me());
    Native.pickContactFn = () async => {'name': 'ماجد', 'phone': '0555111002'};
    var added = false;
    server.on('GET', '/api/partner/p1/invites', (_) => {'items': []});
    server.on('GET', '/api/partner/p1/people', (_) => {'role': 'worker', 'reasons': ['لم يرد'], 'items': added ? [{'id': 'v7', 'name': 'ماجد', 'phone': '966555111002', 'state': 'new', 'inviteId': 'v7', 'wa': 'https://wa.me/966555111002?text=hi', 'log': []}] : []});
    server.on('POST', '/api/partner/p1/invites', (_) { added = true; return {'added': [], 'failed': []}; });
    await t.pumpWidget(MaterialApp(home: AddPeopleScreen(title: 'أضف فنيين', listPath: '/api/partner/p1/invites', addPath: '/api/partner/p1/invites', sentPath: (id) => '/api/partner/p1/invites/$id/sent', cards: PersonCards(path: '/api/partner/p1/people', role: 'worker', api: PersonApi.partner('p1')))));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('np_contacts')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('np_add')), findsNothing);          // الفني يُضاف فور اختياره بلا زر ثانٍ
    expect(find.byKey(const Key('person_inv_v7')), findsOneWidget);           // بطاقة متابعة
    await openMore(t, 'v7');
    expect(find.byKey(const Key('vid_v7')), findsOneWidget);                  // فيها فيديو المهام
    expect(find.byKey(const Key('next_v7')), findsOneWidget);                 // والرسالة بالرابط
  });

  testWidgets('بطاقة الدعوة: المُرسِل يختار لغة الرسالة، فتُبنى بلغتها ويصل الاختيار للخادم', (t) async {
    await setupApp(t, user: me());
    shopRoutes();
    server.json('GET', '/api/partner/p1/people', {'role': 'worker', 'reasons': [], 'items': [
      {'id': 'w9', 'name': 'أحمد', 'phone': '923001234567', 'state': 'sent', 'inviteId': 'w9', 'wa': 'https://wa.me/923001234567?text=x', 'stage': 'sent', 'lang': 'ur', 'since': 1, 'reason': null, 'next': null, 'log': [], 'candidates': []}]});
    server.json('POST', '/api/partner/p1/invites/w9/lang', {'ok': true, 'lang': 'en', 'wa': 'https://wa.me/923001234567?text=y'});
    await t.pumpWidget(const MaterialApp(home: ShopHome(viewToken: 'p1', viewName: 'محل الأمانة')));
    await t.pumpAndSettle();
    await t.tap(find.text('فريقي'));
    await t.pumpAndSettle();
    await openMore(t, 'w9');
    expect(find.text('اردو'), findsWidgets);                                  // لغة رسالته المقترحة من رقمه
    await t.tap(find.byKey(const Key('lang_w9')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('msglang_en')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/partner/p1/invites/w9/lang').single.$3, {'lang': 'en'});
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('لوحة المؤسسة: دعوات عمّالها بطاقات متابعة (المرحلة، الرابط، الفيديو، الاتصال، الحذف)', (t) async {
    await setupApp(t, user: me());
    session.net = {'est': {'token': 'e1', 'name': 'مؤسسة الأمل'}, 'shop': null, 'owner': false};
    final shared = <String>[];
    Native.shareFileFn = (asset, text, phone) async { shared.add('$asset|$phone'); return true; };
    server.json('GET', '/api/est/e1/state', {'name': 'مؤسسة الأمل', 'workers': [], 'tickets': [], 'shops': [{'id': 'p1', 'name': 'محل النور'}], 'invites': []});
    server.json('GET', '/api/est/e1/people', {'role': 'worker', 'reasons': ['لم يرد'], 'items': [
      {'id': 'x1', 'name': 'عامل أ', 'phone': '966555000444', 'state': 'sent', 'inviteId': 'x1', 'wa': 'https://wa.me/966555000444?text=x', 'stage': 'sent', 'since': 1, 'reason': null, 'next': null, 'log': [], 'candidates': []}]});
    server.json('POST', '/api/est/e1/invites/x1/sent', {'ok': true});
    server.json('POST', '/api/est/e1/invites/x1/delete', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: EstHome()));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('est_invites_title')), findsOneWidget);
    expect(find.byKey(const Key('bar_x1')), findsOneWidget);
    await t.tap(find.byKey(const Key('next_x1')));
    await t.pumpAndSettle();
    expect(launched.last, startsWith('https://wa.me/966555000444'));
    await yesSent(t);
    await openMore(t, 'x1');
    await t.tap(find.byKey(const Key('vid_x1')));
    await t.pumpAndSettle();
    expect(shared, ['v/guide-tech.mp4|966555000444']);
    await yesSent(t);
    await openMore(t, 'x1');
    await t.tap(find.byKey(const Key('del_x1')));
    await t.pumpAndSettle();
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/est/e1/invites/x1/delete'), hasLength(1));
    await t.pumpWidget(const SizedBox());
    session.net = null;
  });

  testWidgets('المزيد في صفحة المحل: رسائل وكشف وأسعار ومتابعة وملصق، كلها داخل التطبيق', (t) async {
    await setupApp(t, user: me());
    shopRoutes();
    server.json('GET', '/api/partner/p1/support', {'threads': [{'userId': 'u7', 'name': 'هند', 'unread': 1, 'messages': [{'from': 'user', 'text': 'متى يصل؟'}]}]});
    server.json('POST', '/api/partner/p1/support/u7', {'ok': true});
    server.json('GET', '/api/partner/p1/statement', {'totals': {'accrued': 10, 'paid': 0, 'held': 0, 'orders': 2}, 'items': [{'worker': 'نادر', 'share': 5, 'collected': 100, 'at': 1700000000000, 'status': 'accrued'}]});
    server.json('GET', '/api/partner/p1/menu', {'crafts': [{'id': 'ac', 'name': 'مكيفات', 'services': [{'id': 'clean', 'icon': '', 'name': 'تنظيف', 'price': null, 'market': null, 'base': 80}]}]});
    server.json('POST', '/api/partner/p1/menu', {'ok': true});
    server.json('GET', '/api/partner/p1/live', {'workers': [{'id': 'w1', 'name': 'نادر', 'craft': 'ac', 'phone': '966555020202', 'state': 'offline'}], 'claims': [{'text': 'عاد العطل', 'status': 'open'}]});
    server.json('GET', '/api/partner/p1/qr', {'name': 'محل الأمانة', 'code': 'ABC123', 'link': 'https://x/q/ABC123', 'rows': ['101', '010', '101']});
    await t.pumpWidget(const MaterialApp(home: ShopHome(viewToken: 'p1', viewName: 'محل الأمانة')));
    await t.pumpAndSettle();
    await t.tap(find.text('المزيد'));
    await t.pumpAndSettle();

    Future<void> open(String key) async {
      await t.tap(find.byKey(Key(key)));
      await t.pumpAndSettle();
    }

    Future<void> back() async {
      await t.pageBack();
      await t.pumpAndSettle();
    }

    await open('more_messages');
    await t.tap(find.byKey(const Key('reply_u7')));
    await t.pumpAndSettle();
    await t.enterText(find.byKey(const Key('reply_text')), 'خلال ساعة');
    await t.tap(find.byKey(const Key('reply_send')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/partner/p1/support/u7').single.$3, {'text': 'خلال ساعة'});
    await back();

    await open('more_statement');
    expect(find.textContaining('نادر · 5 ريال'), findsOneWidget);
    await back();

    await open('more_prices');
    await t.enterText(find.byKey(const Key('price_clean')), '90');
    await t.testTextInput.receiveAction(TextInputAction.done);   // الحفظ تلقائي عند انتهاء الكتابة
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/partner/p1/menu').single.$3, {'prices': {'clean': 90}});
    await back();

    await open('more_live');
    expect(find.text('عاد العطل'), findsOneWidget);
    await back();

    await open('more_poster');
    expect(find.byKey(const Key('qr_paint')), findsOneWidget);
    expect(find.text('ABC123'), findsNothing);
    await back();

    await open('more_add_workers');
    expect(find.byType(AddPeopleScreen), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('تعديل بيانات الفني من صفحة المحل', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/config', {'crafts': [{'id': 'ac', 'name': 'مكيفات'}, {'id': 'plumbing', 'name': 'سباكة'}]});
    server.json('POST', '/api/partner/p1/workers/w1/edit', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: EditWorkerScreen(token: 'p1', worker: {'id': 'w1', 'name': 'نادر', 'phone': '966555020202', 'craftId': 'ac', 'claimed': false})));
    await t.pumpAndSettle();
    await t.enterText(find.byKey(const Key('edit_name')), 'نادر علي');
    await t.tap(find.text('سباكة'));
    await t.tap(find.byKey(const Key('edit_save')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/partner/p1/workers/w1/edit').single.$3, {'name': 'نادر علي', 'phone': '0555020202', 'craft': 'plumbing'});
  });

  testWidgets('تسجيل المحل: ثلاث خطوات قصيرة، والمسؤول بطاقة من الحساب', (t) async {
    await setupApp(t, user: me(), location: const LatLng(21.54, 39.17));
    session.user = {...me()['user'] as Map<String, dynamic>};
    server.json('POST', '/api/shop-signup', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: ShopSignupScreen()));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('sg_change')), findsOneWidget);
    expect(find.byKey(const Key('sg_phone')), findsNothing);
    await t.enterText(find.byKey(const Key('sg_name')), 'محل النور');
    await t.ensureVisible(find.byKey(const Key('sg_next1')));
    await t.tap(find.byKey(const Key('sg_next1')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('craft_ac')));
    await t.tap(find.byKey(const Key('craft_ac')));
    await t.ensureVisible(find.byKey(const Key('sg_next2')));
    await t.tap(find.byKey(const Key('sg_next2')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('use_my_location')));
    await t.pump();
    await t.ensureVisible(find.byKey(const Key('sg_send')));
    await t.tap(find.byKey(const Key('sg_send')));
    await t.pumpAndSettle();
    final c = server.where('POST', '/api/shop-signup').single.$3;
    expect(c['contact'], 'سعد');
    expect(c['phone'], '0500000001');
    expect(c['crafts'], ['ac']);
    session.user = null;
  });

  testWidgets('تعيين مشرف: الحي الأكبر بلا مشرف يُقترح تلقائياً فيكفي الاسم والجوال ثم الإرسال', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/areas', {'total': 2, 'covered': 1, 'best': {'id': 'd1', 'name': 'الصفا', 'reachable': 10, 'supervisor': null, 'invited': 0}, 'items': [
      {'id': 'd1', 'name': 'الصفا', 'reachable': 10, 'supervisor': null, 'invited': 0},
    ]});
    server.json('POST', '/api/admin/invites', {'added': [{'id': 'v8', 'wa': 'https://wa.me/966555333222?text=x'}], 'failed': []});
    server.json('POST', '/api/admin/invites/v8/sent', {'ok': true});
    server.json('GET', '/api/admin/invites/follow', {'reasons': [], 'items': []});
    await t.pumpWidget(const MaterialApp(home: AddSupervisorScreen()));
    await t.pumpAndSettle();
    expect(find.textContaining('مقترح: الصفا'), findsOneWidget);
    await t.enterText(find.byKey(const Key('sup_name')), 'سلمى');
    await t.enterText(find.byKey(const Key('sup_phone')), '0555333222');
    await t.pumpAndSettle();
    expect(t.widget<ButtonStyleButton>(find.byKey(const Key('sup_send'))).onPressed, isNotNull);
    await t.ensureVisible(find.byKey(const Key('sup_send')));
    await t.tap(find.byKey(const Key('sup_send')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/invites').single.$3['district'], 'd1');
  });

  testWidgets('تعيين مشرف: لا إرسال قبل اختيار الحي، والحي يرافق الدعوة', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/areas', {'total': 2, 'covered': 1, 'items': [
      {'id': 'd1', 'name': 'الصفا', 'reachable': 10, 'supervisor': null, 'invited': 0},
      {'id': 'd2', 'name': 'النزهة', 'reachable': 6, 'supervisor': 'سعد', 'invited': 0},
    ]});
    server.json('POST', '/api/admin/invites', {'added': [{'id': 'v7', 'wa': 'https://wa.me/966555333111?text=x'}], 'failed': []});
    server.json('POST', '/api/admin/invites/v7/sent', {'ok': true});
    server.json('GET', '/api/admin/invites/follow', {'reasons': ['لم يرد'], 'items': [
      {'id': 'v6', 'name': 'قديم', 'phone': '966555000006', 'type': 'supervisor', 'typeName': 'مشرف', 'stage': 'opened', 'since': 1, 'wa': 'https://wa.me/966555000006', 'log': []},
      {'id': 'v7', 'name': 'خالد', 'phone': '966555333111', 'type': 'supervisor', 'typeName': 'مشرف', 'stage': 'sent', 'since': 2, 'wa': 'https://wa.me/966555333111', 'log': []},
    ]});
    await t.pumpWidget(MaterialApp(home: Scaffold(body: Builder(builder: (c) => TextButton(key: const Key('open_add'), onPressed: () => Navigator.of(c).push(MaterialPageRoute(builder: (_) => const AddSupervisorScreen())), child: const Text('افتح'))))));
    await t.tap(find.byKey(const Key('open_add')));
    await t.pumpAndSettle();
    await t.enterText(find.byKey(const Key('sup_name')), 'خالد');
    await t.enterText(find.byKey(const Key('sup_phone')), '0555333111');
    await t.pumpAndSettle();
    expect(t.widget<ButtonStyleButton>(find.byKey(const Key('sup_send'))).onPressed, isNull);
    await t.tap(find.byKey(const Key('sup_pick')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('district_d2')), findsNothing);          // من له مشرف لا يظهر إلا في «الكل»
    await t.tap(find.byKey(const Key('district_all')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('district_d2')), findsOneWidget);
    await t.enterText(find.byKey(const Key('district_search')), 'الصفا');
    await t.pumpAndSettle();
    expect(find.byKey(const Key('district_d2')), findsNothing);
    await t.tap(find.byKey(const Key('district_d1')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('sup_send')));
    await t.tap(find.byKey(const Key('sup_send')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/invites').single.$3, {'type': 'supervisor', 'district': 'd1', 'items': [{'name': 'خالد', 'phone': '0555333111'}]});
    expect(launched.single, startsWith('https://wa.me/966555333111'));
    await yesSent(t);
    await t.pumpAndSettle();
    // بعد الإرسال: يعود إلى «الأشخاص» ويُخبره أن بطاقته هناك (لا شاشة متابعة منفصلة)
    expect(find.byType(AddSupervisorScreen), findsNothing);          // عاد إلى «الأشخاص»
    expect(find.textContaining('أُرسلت الدعوة إلى خالد'), findsOneWidget);
  });

  testWidgets('محل المشرف: يُملأ من الخريطة ويُرسل، أو «ليس عندي محل»', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/setup/$tok', {'go': '/team'});
    server.json('GET', '/api/me', me());
    server.json('GET', '/api/me/network', net(supervisor: true));
    await t.pumpWidget(MaterialApp(home: InviteSetupScreen(setup: {'token': tok, 'key': 'k9', 'type': 'supervisor', 'name': 'خالد', 'by': 'إدارة معلم', 'crafts': ['ac'], 'lat': 21.54, 'lng': 39.17})));
    expect(find.byKey(const Key('setup_no_shop')), findsOneWidget);
    await t.tap(find.byKey(const Key('setup_next')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('setup_send')));
    await t.tap(find.byKey(const Key('setup_send')));
    await t.pumpAndSettle();
    final c = server.where('POST', '/api/link/setup/$tok').single.$3;
    expect(c['crafts'], ['ac']);
    expect(c['lat'], 21.54);
  });

  testWidgets('حصص المشرفين: «حوّلتُ له» يؤكَّد ثم يسجَّل', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/supervisors/money', {'items': [{'id': 'abc', 'name': 'خالد', 'due': 6, 'paid': 0, 'orders': 3}]});
    server.json('POST', '/api/admin/supervisors/abc/settle', {'ok': true, 'sum': 6});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: SupervisorShares())));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('sup_pay_abc')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/supervisors/abc/settle'), isEmpty);
    await t.tap(find.byKey(const Key('sup_paid_yes')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/supervisors/abc/settle'), hasLength(1));
  });

  testWidgets('المدير: «أضيف مشرفاً بنفسي» من «اليوم» ومن صفحة الحي بحيّه جاهزاً', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/areas', {'total': 22, 'covered': 0, 'closed': 0, 'best': {'id': 'd1', 'name': 'الصفا', 'reachable': 10}, 'items': []});
    server.json('GET', '/api/admin/areas/d1', {'district': {'id': 'd1', 'name': 'المنتزهات'}, 'type': 'supervisor', 'supervisor': null, 'items': []});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: AreasBanner()))));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('areas_all')), findsOneWidget);          // «لوحة الإدارة» سطر واحد
    expect(find.textContaining('أحياء مقفلة 0 من 22'), findsOneWidget);
    expect(find.byKey(const Key('areas_add_self')), findsNothing);
    await t.tap(find.byKey(const Key('areas_all')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('areas_add_self')));
    await t.pumpAndSettle();
    expect(find.byType(AddSupervisorScreen), findsOneWidget);
    expect(find.byType(NavigationBar), findsOneWidget);                 // الشريط السفلي يبقى
    await t.pumpWidget(const SizedBox());
    await t.pumpWidget(const MaterialApp(home: AreaScreen(id: 'd1')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('area_add_self')));
    await t.pumpAndSettle();
    expect(find.textContaining('المنتزهات · محل'), findsNothing);
    expect(find.textContaining('المنتزهات'), findsWidgets);
  });

  testWidgets('آيبان العمولة: المالك يضيفه، والفني يراه وينسخه', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('POST', '/api/admin/finance/payto', {'ok': true});
    var saved = 0;
    await t.pumpWidget(MaterialApp(home: Scaffold(body: PayToAdmin(payTo: null, onSaved: () async => saved++))));
    await t.tap(find.byKey(const Key('payto_edit')));
    await t.pumpAndSettle();
    await t.enterText(find.byKey(const Key('payto_name')), 'معلم');
    await t.enterText(find.byKey(const Key('payto_iban')), 'SA0380000000608010167519');
    await t.tap(find.byKey(const Key('payto_save')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/finance/payto').single.$3['iban'], 'SA0380000000608010167519');
    expect(saved, 1);
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: PayToCard(payTo: {'name': 'معلم', 'bank': 'الراجحي', 'iban': 'SA0380000000608010167519'}))));
    await t.pumpAndSettle();
    expect(find.textContaining('SA03 8000'), findsOneWidget);
    expect(find.byKey(const Key('copy_iban')), findsOneWidget);
  });

  testWidgets('الدعوة: تفتح محادثة صاحب الرقم مباشرة والرسالة جاهزة بنصها ورابط المقطع، بلا مشاركة ملف', (t) async {
    await setupApp(t, user: me());
    final text = 'السلام عليكم\nمقطع قصير:\nhttps://moallem.wardyat.net/v/guide-sup.mp4\n\nثم اضغط رابطك:\nhttps://moallem.wardyat.net/l/abc';
    final wa = 'https://wa.me/966555000111?text=${Uri.encodeComponent(text)}';
    final shared = <String>[];
    Native.shareFileFn = (a, txt, p) async { shared.add('$a|$p'); return true; };   // لا يجوز استدعاؤه
    late BuildContext ctx;
    await t.pumpWidget(MaterialApp(home: Builder(builder: (c) { ctx = c; return const SizedBox(); })));
    await sendInvite(ctx, wa);
    expect(shared, isEmpty);
    expect(launched.single, startsWith('https://wa.me/966555000111?text='));      // رقمه في الرابط: محادثته مباشرة
    final sent = Uri.parse(launched.single).queryParameters['text']!;
    expect(sent, contains('guide-sup.mp4'));                                      // المقطع رابطاً في الرسالة الجاهزة
    expect(sent, contains('/l/abc'));
  });

  testWidgets('الدعوة داخل التطبيق: المحادثة بلا رابط المقطع، ثم الفيديوهان ملفين بخطوتين', (t) async {
    await setupApp(t, user: me());
    resetInviteVideoGuard();
    String wa(String ph) => 'https://wa.me/$ph?text=${Uri.encodeComponent('السلام عليكم\nمقطع قصير:\nhttps://moallem.wardyat.net/v/sup.mp4\n\nرابطك:\nhttps://moallem.wardyat.net/l/abc')}';
    final shared = <String>[];
    Native.shareFileFn = (a, txt, p) async { shared.add('$a|$p'); return true; };
    late BuildContext ctx;
    await t.pumpWidget(MaterialApp(home: Scaffold(body: Builder(builder: (c) { ctx = c; return const SizedBox(); }))));
    sendInvite(ctx, wa('966555000111'), native: true);
    await t.pumpAndSettle();
    final sent = Uri.parse(launched.single).queryParameters['text']!;
    expect(sent, isNot(contains('.mp4')));
    expect(sent, contains('/l/abc'));
    expect(find.byKey(const Key('invite_steps')), findsOneWidget);
    expect(shared, isEmpty);
    await t.tap(find.byKey(const Key('invite_step_2')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('sent_yes')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('invite_step_3')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('sent_yes')));
    await t.pumpAndSettle();
    expect(shared, ['v/sup.mp4|966555000111', 'v/guide-sup.mp4|966555000111']);
    await t.tap(find.byKey(const Key('invite_steps_close')));
    await t.pumpAndSettle();
  });

  Map<String, dynamic> supRow({int shops = 3, num due = 8}) => {'id': 'a1', 'staffId': 'a1b2c3d4e5', 'name': 'منى', 'phone': '966555000001', 'state': 'linked', 'inviteId': null, 'wa': 'https://wa.me/966555000001?text=t',
        'districtNames': ['الحمراء'], 'shopsCount': shops, 'shopNames': ['محل النور', 'محل الأمانة', 'محل الصفا'].take(shops).toList(), 'due': due, 'paid': 4, 'orders': 12,
        'others': [{'id': 'b2c3d4e5f6', 'name': 'سعد'}]};

  testWidgets('بطاقة المشرف: أرقامه وكل أزراره على البطاقة، ونقل محلاته لمشرف محدد وسحب صلاحيته بلا شاشة أخرى', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/people/supervisor', {'role': 'supervisor', 'reasons': [], 'items': [supRow()]});
    server.json('POST', '/api/admin/staff/a1b2c3d4e5/remove', {'ok': true, 'movable': 3, 'left': 0, 'deleted': false});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'supervisor'))));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('sup_n_shops_a1b2c3d4e5')), findsOneWidget);
    expect(find.text('8 ريال'), findsOneWidget);
    expect(find.byKey(const Key('sup_settle_a1b2c3d4e5')), findsOneWidget);
    await openMore(t, 'a1');
    expect(find.byKey(const Key('call_a1')), findsOneWidget);
    expect(find.textContaining('محل النور'), findsOneWidget);
    await openMore(t, 'a1');
    await t.tap(find.byKey(const Key('rm_a1')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('sup_tf_b2c3d4e5f6')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('sup_revoke')));
    await t.tap(find.byKey(const Key('sup_revoke')));
    await t.pumpAndSettle();
    expect(find.textContaining('محلاته (3) كلها تنتقل إلى سعد'), findsOneWidget);
    expect(find.textContaining('مستحقاته (8 ريال)'), findsOneWidget);
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/staff/a1b2c3d4e5/remove').single.$3, {'deleteAccount': false, 'transferTo': 'b2c3d4e5f6'});
  });

  testWidgets('بطاقة المشرف: حذفه وحسابه مع حذف محلاته من البطاقة نفسها', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/people/supervisor', {'role': 'supervisor', 'reasons': [], 'items': [supRow(shops: 2, due: 0)]});
    server.json('POST', '/api/admin/staff/a1b2c3d4e5/remove', {'ok': true, 'movable': 0, 'left': 0, 'shopsDeleted': 2, 'deleted': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: RolePeople(role: 'supervisor'))));
    await t.pumpAndSettle();
    await openMore(t, 'a1');
    await t.tap(find.byKey(const Key('rm_a1')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('sup_tf_delete')));
    await t.tap(find.byKey(const Key('sup_tf_delete')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('sup_delete')));
    await t.tap(find.byKey(const Key('sup_delete')));
    await t.pumpAndSettle();
    expect(find.textContaining('محلاته (2) تُحذف نهائياً'), findsOneWidget);
    (t.widget(find.byKey(const Key('confirm_yes'))) as FilledButton).onPressed!();
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/staff/a1b2c3d4e5/remove').single.$3, {'deleteAccount': true, 'transferTo': 'delete'});
  });

  testWidgets('الشجرة الكاملة: ملخص الدعوات وألوان التفاعل وتصفية بالمستوى', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/people/tree/all', {
      'levels': {'idle': 'دعوة لم تُرسل', 'hot': 'نشط اليوم', 'cold': 'ارتبط ثم غاب أكثر من أسبوع'}, 'counts': {'hot': 1, 'cold': 1, 'idle': 1}, 'trackingSince': 1,
      'invites': {'total': 3, 'sent': 2, 'opened': 1, 'done': 1, 'unsent': 1, 'byType': {'shop': {'total': 2, 'sent': 1, 'done': 1}}},
      'root': {'role': 'owner', 'id': 'owner', 'name': 'معلم', 'sub': '1 مشرفين', 'children': [
        {'role': 'supervisor', 'id': 's1', 'name': 'سعد', 'level': 'hot', 'last': DateTime.now().millisecondsSinceEpoch, 'inv': {'total': 2, 'sent': 1, 'opened': 1, 'done': 1}, 'children': [
          {'role': 'shop', 'id': 'p1', 'name': 'محل أ', 'level': 'cold', 'children': []},
          {'role': 'worker', 'id': 'i1', 'name': 'جديد', 'invite': true, 'level': 'idle', 'children': []},
        ]},
      ]},
    });
    await t.pumpWidget(const MaterialApp(home: TreeAllScreen()));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('tree_inv_total')), findsOneWidget);
    expect(find.textContaining('3 دعوة'), findsOneWidget);
    expect(find.byKey(const Key('tinv_supervisor:s1')), findsOneWidget);
    expect(find.text('محل أ'), findsNothing);                      // مطوية حتى تُفتح
    await t.tap(find.byKey(const Key('ta_supervisor:s1')));
    await t.pumpAndSettle();
    expect(find.text('محل أ'), findsOneWidget);
    expect(find.text('جديد'), findsOneWidget);
    await t.tap(find.byKey(const Key('lv_cold')));
    await t.pumpAndSettle();
    expect(find.text('محل أ'), findsOneWidget); expect(find.text('جديد'), findsNothing);   // التصفية بالمستوى
  });
  testWidgets('الفني: «فريقي» رحلة بدوائر وبطاقة وزر واحد، وتوزيع الـ10', (t) async {
    await setupApp(t, user: me(role: 'worker'));
    server.json('GET', '/api/worker/team', {
      'ready': true, 'shop': 'محل النور', 'perOrder': 3, 'shopKeeps': 2,
      'stats': {'invited': 2, 'registered': 1, 'orders': 4, 'earned': 12, 'due': 12, 'paid': 0},
      'items': [
        {'id': 'v1', 'name': 'محمد', 'status': 'linked', 'stg': {'n': 5}, 'wa': 'https://wa.me/1'},
        {'id': 'v2', 'name': 'سعيد', 'status': 'sent', 'stg': {'n': 2}, 'wa': 'https://wa.me/2'},
        {'id': 'v3', 'name': 'فهد', 'status': 'new', 'stg': {'n': 1}, 'wa': 'https://wa.me/3'},
      ],
    });
    await t.pumpWidget(const MaterialApp(home: TeamBuildScreen()));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('team_dot_0')), findsOneWidget);
    expect(find.byKey(const Key('team_dot_2')), findsOneWidget);
    expect(find.textContaining('طلب بـ 10 ريال'), findsOneWidget);
    expect(find.text('12'), findsWidgets);
    expect(find.text('فهد'), findsOneWidget);                 // أول من لم يُراسَل
    expect(find.byKey(const Key('team_go')), findsOneWidget);
    await t.tap(find.byKey(const Key('team_dot_1')));
    await t.pumpAndSettle();
    expect(find.text('سعيد'), findsOneWidget);
    expect(find.textContaining('أكمل: الفيديو'), findsOneWidget);
  });

  testWidgets('المحل: «كبّر فريقك» بنفس الرحلة وتوزيع الحالتين', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/partner/tok1/invites', {'items': [
      {'id': 'v1', 'type': 'worker', 'name': 'بلال', 'status': 'sent', 'stg': {'n': 3}, 'wa': 'https://wa.me/1'},
      {'id': 'v2', 'type': 'worker', 'name': 'رامي', 'status': 'new', 'stg': {'n': 1}, 'wa': 'https://wa.me/2'},
    ]});
    await t.pumpWidget(const MaterialApp(home: TeamBuildScreen(shopToken: 'tok1')));
    await t.pumpAndSettle();
    expect(find.text('كبّر فريقك'), findsOneWidget);
    expect(find.textContaining('فني جلبه فني آخر'), findsOneWidget);
    expect(find.text('رامي'), findsOneWidget);
    expect(find.byKey(const Key('team_go')), findsOneWidget);
  });

  testWidgets('المدير: حصص من جلبوا فنيين وزر «حوّلت»', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}), staffMode: true);
    server.json('GET', '/api/admin/recruiters/money', {'perOrder': 3, 'items': [{'id': 'w9', 'name': 'سالم', 'due': 9, 'paid': 0, 'orders': 3, 'total': 9}]});
    server.json('POST', '/api/admin/recruiters/w9/settle', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: RecruiterShares()))));
    await t.pumpAndSettle();
    expect(find.textContaining('له 9 ريال'), findsOneWidget);
    await t.tap(find.byKey(const Key('rec_pay_w9')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('rec_paid_yes')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/admin/recruiters/w9/settle'), hasLength(1));
  });

}
