// شاشة «تحكّم» عند المشرف: طلب إيقاف بسبب فقط
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/net/control_screen.dart';
import 'helpers.dart';

void main() {
  testWidgets('المشرف يرى «اطلب إيقافه» وحده، ويرسل السبب', (t) async {
    await setupApp(t, staffMode: true);
    server.json('GET', '/api/admin/control/shop/p1', {'status': 'active', 'actions': ['ask_suspend'], 'holds': [], 'replacements': [], 'history': [], 'canDelete': false});
    server.json('POST', '/api/admin/control/shop/p1', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: ControlScreen(role: 'shop', id: 'p1', name: 'محل')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('ctl_ask_suspend')), findsOneWidget);
    expect(find.byKey(const Key('ctl_ban')), findsNothing);
    expect(find.byKey(const Key('ctl_delete')), findsNothing);
    await t.tap(find.byKey(const Key('ctl_ask_suspend')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('why_0')));
    await t.pumpAndSettle();
    expect(find.textContaining('سُجّل في سجله'), findsOneWidget);
    expect(server.where('POST', '/api/admin/control/shop/p1').single.$3, {'action': 'ask_suspend', 'reason': 'شكاوى العملاء'});
    await closeApp(t);
  });
}
