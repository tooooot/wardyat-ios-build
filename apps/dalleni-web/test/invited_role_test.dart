import 'package:fanni/ui/account.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers.dart';

void main() {
  testWidgets('المدعو لا يُخيَّر بين عميل وفني ومحل', (t) async {
    final m = me(role: 'worker');
    (m['user'] as Map)['invited'] = true;
    await setupApp(t, user: m);
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: AccountScreen())));
    await t.pump(const Duration(seconds: 1));
    expect(find.byKey(const Key('role_switch')), findsNothing);
    expect(find.byKey(const Key('logout')), findsOneWidget);
  });
}
