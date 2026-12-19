// لقطات بصرية للغلاف الجديد: تُحفظ في shots/ وتُرفع من سير العمل (dalleni-shell-shots.yml)
import 'dart:io';
import 'dart:ui' as ui;
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:fanni/api.dart';
import 'package:fanni/shell/app_shell.dart';
import 'package:fanni/shell/order_chat.dart';
import 'package:fanni/shell/order_log.dart';
import 'package:fanni/shell/orders_tab.dart';
import 'package:fanni/shell/order_chat_screen.dart';

Future<void> _fonts() async {
  Future<void> load(String fam, List<String> files) async {
    final l = FontLoader(fam);
    for (final f in files) { l.addFont(rootBundle.load(f)); }
    await l.load();
  }
  await load('Tajawal', ['assets/fonts/Tajawal-Regular.ttf', 'assets/fonts/Tajawal-Bold.ttf', 'assets/fonts/Tajawal-ExtraBold.ttf']);
  await load('MaterialIcons', ['fonts/MaterialIcons-Regular.otf']);
}

final _key = GlobalKey();

Widget _frame(Widget child) => RepaintBoundary(
      key: _key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: ThemeData(useMaterial3: true, fontFamily: 'Tajawal', scaffoldBackgroundColor: const Color(0xFFF6F7FB)),
        home: child,
      ),
    );

Future<void> _shot(WidgetTester t, String name) async {
  await t.runAsync(() async {
    final b = _key.currentContext!.findRenderObject() as RenderRepaintBoundary;
    final img = await b.toImage(pixelRatio: 2);
    final d = await img.toByteData(format: ui.ImageByteFormat.png);
    File('shots/$name.png')..createSync(recursive: true)..writeAsBytesSync(d!.buffer.asUint8List());
  });
}

http.Response _j(Object o) => http.Response(jsonEncode(o), 200, headers: {'content-type': 'application/json; charset=utf-8'});

void main() {
  final events = [
    {'at': 1797500000000, 'type': 'open', 'text': 'وصل طلبك: سباكة · تسريب في الحوض'},
    {'at': 1797500060000, 'type': 'msg', 'text': 'السلام عليكم، متى تقدر تصل؟', 'by': {'side': 'c', 'name': 'سعد', 'role': 'عميل'}},
    {'at': 1797500120000, 'type': 'msg', 'text': 'وعليكم السلام، خلال ساعة بإذن الله', 'by': {'side': 't', 'name': 'أبو سالم', 'role': 'فني'}},
    {'at': 1797500180000, 'type': 'msg', 'text': 'وأحضر معي القطعة', 'by': {'side': 't', 'name': 'أبو سالم', 'role': 'فني'}},
    {'at': 1797503000000, 'type': 'enroute', 'text': 'الفني في الطريق'},
    {'at': 1797503600000, 'type': 'dispute', 'text': 'اعتراض على السعر: ٨٠ ريالاً كثير', 'by': {'side': 'c', 'name': 'سعد', 'role': 'عميل'}},
    {'at': 1797503700000, 'type': 'msg', 'text': 'نتفق على ٦٠ ريالاً', 'by': {'side': 'shop', 'name': 'محل الأمانة', 'role': 'محل'}},
  ];

  setUpAll(_fonts);

  testWidgets('لقطة: الغلاف لكل دور', (t) async {
    t.view.physicalSize = const Size(820, 1720);
    t.view.devicePixelRatio = 2;
    for (final r in ['cust', 'tech', 'shop', 'sup', 'own', 'est']) {
      await t.pumpWidget(_frame(AppShell(role: r, badges: const {'msg': 2, 'prof': 3, 'team': 1})));
      await t.pump();
      await _shot(t, 'shell_$r');
    }
  });

  testWidgets('لقطة: الدليل للمحل', (t) async {
    t.view.physicalSize = const Size(820, 1720);
    t.view.devicePixelRatio = 2;
    await t.pumpWidget(_frame(const AppShell(role: 'shop', badges: {'msg': 2})));
    await t.pump();
    await t.tap(find.byKey(const Key('guide_start')));
    await t.pump();
    await t.pump();
    await _shot(t, 'guide_shop_step1');
    await t.tap(find.byKey(const Key('shell_tab_prof')));
    await t.pump();
    await t.pump();
    await _shot(t, 'guide_shop_step2');
  });

  testWidgets('لقطة: الطلب كمحادثة للعميل وللمحل', (t) async {
    t.view.physicalSize = const Size(820, 1720);
    t.view.devicePixelRatio = 2;
    await t.pumpWidget(_frame(Scaffold(appBar: AppBar(title: const Text('سباكة')), body: OrderChatView(lines: orderLines(events, viewerSide: 'c'), actionBar: const _Bar()))));
    await t.pump();
    await _shot(t, 'chat_customer');
    await t.pumpWidget(_frame(Scaffold(appBar: AppBar(title: const Text('سباكة')), body: OrderChatView(lines: orderLines(events, viewerSide: 'shop')))));
    await t.pump();
    await _shot(t, 'chat_shop');
  });

  testWidgets('لقطة: قائمة طلبات العميل', (t) async {
    t.view.physicalSize = const Size(820, 1720);
    t.view.devicePixelRatio = 2;
    final old = Api.client;
    Api.client = MockClient((r) async => _j({'request': {'id': 'r1', 'craftName': 'سباكة', 'status': 'open', 'events': events}}));
    await t.pumpWidget(_frame(const Scaffold(body: ShellOrdersTab(role: 'cust'))));
    await t.pump();
    await t.pump();
    await _shot(t, 'orders_customer');
    await t.pumpWidget(const SizedBox());
    Api.client = old;
  });

  for (final role in ['cust', 'tech', 'shop', 'sup', 'own']) {
    testWidgets('لقطات شاملة: $role', (t) async {
      t.view.physicalSize = const Size(820, 1720);
      t.view.devicePixelRatio = 2;
      final st = role == 'cust' ? 'quoted' : role == 'tech' ? 'assigned' : 'working';
      final req = {'id': 'r1', 'craft': 'plumbing', 'craftName': 'سباكة', 'status': st, 'events': events, 'worker': {'name': 'أبو سالم'}};
      final chat = [
        {'from': 'customer', 'text': 'السلام عليكم، متى تقدر تصل؟', 'at': 1797500060000},
        {'from': 'worker', 'text': 'وعليكم السلام، خلال ساعة بإذن الله', 'at': 1797500120000},
      ];
      final old = Api.client;
      Api.client = MockClient((r) async {
        final p = r.url.path;
        if (p.endsWith('/chat')) return _j({'messages': chat});
        if (p == '/api/requests/active') return _j({'request': req});
        if (p == '/api/worker/requests') return _j({'assigned': [req]});
        if (p == '/api/partner/tk/orders' || p == '/api/admin/requests') return _j({'items': [req, {...req, 'id': 'r2', 'craftName': 'كهرباء', 'status': 'searching'}]});
        if (p.startsWith('/api/me/case/')) return _j({'id': 'r1', 'role': 'c', 'title': 'ملف #r1', 'header': {'visits': 1, 'techs': 1, 'days': 1, 'complaint': null, 'with': null}, 'items': [{'id': 'x1', 'type': 'sys', 'text': 'وصل طلبك', 'at': 1}], 'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'acts': [], 'turn': null});
        return _j(req);
      });
      final pages = <String, WidgetBuilder>{
        'req': (_) => const ShellOrdersTab(role: 'cust'),
        'ord': (_) => const ShellOrdersTab(role: 'tech'),
        'trip': (_) => ShellOrdersTab(role: role, shopToken: 'tk'),
      };
      await t.pumpWidget(_frame(AppShell(role: role, pages: pages, badges: const {'msg': 2})));
      await t.pump();
      await _shot(t, 'r_${role}_0_first');
      final tab = role == 'cust' ? 'req' : role == 'tech' ? 'ord' : null;
      if (tab != null) {
        await t.tap(find.byKey(Key('shell_tab_$tab')));
        await t.pump();
      }
      await t.pump();
      await t.pump();
      await _shot(t, 'r_${role}_1_orders');
      await t.tap(find.byKey(const Key('order_r1')));
      await t.pumpAndSettle(const Duration(milliseconds: 300));
      await _shot(t, 'r_${role}_2_chat');
      await t.pumpWidget(const SizedBox());
      Api.client = old;
    });
  }

  for (final role in ['tech', 'sup']) {
    testWidgets('لقطات الدليل: $role', (t) async {
      t.view.physicalSize = const Size(820, 1720);
      t.view.devicePixelRatio = 2;
      await t.pumpWidget(_frame(AppShell(role: role)));
      await t.pump();
      await t.tap(find.byKey(const Key('guide_start')));
      await t.pump();
      await t.pump();
      await _shot(t, 'guide_${role}_1');
    });
  }

  testWidgets('لقطة: المؤسسة', (t) async {
    t.view.physicalSize = const Size(820, 1720);
    t.view.devicePixelRatio = 2;
    await t.pumpWidget(_frame(const AppShell(role: 'est', badges: {'msg': 1})));
    await t.pump();
    await _shot(t, 'r_est_0_first');
  });
}

class _Bar extends StatelessWidget {
  const _Bar();
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(10),
        decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: Color(0xFFE0E3EC)))),
        child: Row(children: [
          const Text('إجراؤك التالي', style: TextStyle(fontSize: 12, color: Color(0xFF8A90A2))),
          const SizedBox(width: 10),
          FilledButton(onPressed: () {}, child: const Text('أوافق على ٦٠ ريالاً')),
        ]),
      );
}
