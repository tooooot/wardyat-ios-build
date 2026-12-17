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
