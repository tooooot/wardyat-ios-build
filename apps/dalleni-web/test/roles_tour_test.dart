import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:fanni/api.dart';
import 'package:fanni/shell/orders_tab.dart';

/// جولة الثوابت: كل دور × سيناريوهات قاسية (عادي/بطيء/فارغ/خطأ 500/انقطاع ثم عودة).
/// الثوابت: لا استثناء، لا تحميل أبدي، لا «فارغ» وفي الخادم بيانات، الخطأ له إعادة محاولة، كل طلب يفتح قروبه ويرجع.
http.Response _j(Object o, [int s = 200]) => http.Response(jsonEncode(o), s, headers: {'content-type': 'application/json; charset=utf-8'});

Map<String, dynamic> _req(String id) => {'id': id, 'craftName': 'سباكة', 'status': 'open', 'events': [{'at': 1, 'type': 'open', 'text': 'وصل الطلب'}]};
Map<String, dynamic> _case(String id) => {'id': id, 'role': 'c', 'title': 'ملف #$id', 'header': {'visits': 1, 'techs': 1, 'days': 1, 'complaint': null, 'with': null}, 'items': [{'id': 'x1', 'type': 'sys', 'text': 'TXT', 'at': 1}], 'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'acts': [], 'turn': null};

class Scn { final String name; final String mode; const Scn(this.name, this.mode); }

Object _listFor(String role, List<Map<String, dynamic>> items) => switch (role) {
      'cust' => {'request': items.isEmpty ? null : items.first},
      'tech' => {'assigned': items},
      _ => {'items': items},
    };
bool _isList(String role, String path) => switch (role) {
      'cust' => path == '/api/requests/active',
      'tech' => path == '/api/worker/requests',
      'shop' => path == '/api/partner/tk/orders',
      _ => path == '/api/admin/requests',
    };

void main() {
  for (final role in ['cust', 'tech', 'shop', 'sup', 'own']) {
    group('جولة $role', () {
      Future<void> mount(WidgetTester t) async {
        await t.pumpWidget(MaterialApp(home: Scaffold(body: ShellOrdersTab(role: role, shopToken: role == 'shop' ? 'tk' : null))));
      }
      late http.Client old;
      setUp(() { old = Api.client; Api.clearCache(); });
      tearDown(() { Api.client = old; });

      testWidgets('عادي: القائمة تظهر ولا يظهر «فارغ»، ويفتح كل طلب قروبه ويرجع', (t) async {
        Api.client = MockClient((r) async => _isList(role, r.url.path) ? _j(_listFor(role, [_req('r1'), _req('r2')])) : r.url.path.startsWith('/api/me/case/') ? _j(_case(r.url.pathSegments.last)) : _j({}));
        await mount(t); await t.pump(); await t.pump();
        expect(find.byKey(const Key('orders_empty')), findsNothing);
        if (role == 'cust') { expect(find.byKey(const Key('order_r1')), findsOneWidget); }
        else { expect(find.byKey(const Key('order_r1')), findsOneWidget); expect(find.byKey(const Key('order_r2')), findsOneWidget); }
        await t.tap(find.byKey(const Key('order_r1')));
        await t.pumpAndSettle(const Duration(milliseconds: 300));
        expect(find.text('ملف #r1'), findsOneWidget);
        expect(t.takeException(), isNull);
        await t.pumpWidget(const SizedBox());
      });

      testWidgets('فارغ: رسالة «لا طلبات» لا دوّامة', (t) async {
        Api.client = MockClient((r) async => _j(_listFor(role, [])));
        await mount(t); await t.pump(); await t.pump();
        expect(find.byKey(const Key('orders_empty')), findsOneWidget);
        expect(find.byType(CircularProgressIndicator), findsNothing);
        await t.pumpWidget(const SizedBox());
      });

      testWidgets('بطيء: دوّامة ثم القائمة، بلا تعليق', (t) async {
        Api.client = MockClient((r) async { await Future.delayed(const Duration(seconds: 4)); return _j(_listFor(role, [_req('r1')])); });
        await mount(t); await t.pump();
        expect(find.byType(CircularProgressIndicator), findsOneWidget);
        await t.pump(const Duration(seconds: 5)); await t.pump();
        expect(find.byType(CircularProgressIndicator), findsNothing);
        expect(find.byKey(const Key('order_r1')), findsOneWidget);
        await t.pumpWidget(const SizedBox());
      });

      testWidgets('خطأ 500 ثم انقطاع: رسالة + زر إعادة محاولة يستعيد القائمة عند عودة الخادم', (t) async {
        var mode = 'err';
        Api.client = MockClient((r) async {
          if (mode == 'err') return _j({'error': 'خطأ مؤقت'}, 500);
          if (mode == 'off') throw http.ClientException('انقطاع');
          return _j(_listFor(role, [_req('r1')]));
        });
        await mount(t); await t.pump(); await t.pump();
        expect(find.byKey(const Key('orders_err')), findsOneWidget);
        expect(find.byKey(const Key('orders_retry')), findsOneWidget, reason: 'الخطأ بلا زر إعادة محاولة = المستخدم عالق');
        mode = 'off';
        await t.tap(find.byKey(const Key('orders_retry'))); await t.pump(); await t.pump();
        expect(find.byKey(const Key('orders_err')), findsOneWidget);
        mode = 'ok';
        await t.tap(find.byKey(const Key('orders_retry'))); await t.pump(); await t.pump();
        expect(find.byKey(const Key('order_r1')), findsOneWidget);
        expect(find.byKey(const Key('orders_err')), findsNothing);
        expect(t.takeException(), isNull);
        await t.pumpWidget(const SizedBox());
      });
    });
  }
}
