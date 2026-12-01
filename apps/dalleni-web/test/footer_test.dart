// شريط سفلي تحت كل صفحة مفتوحة فوق الرئيسية: يبقى التنقل ممكناً من أي مكان (حتى الفاتورة)
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers.dart';
import 'staff_test.dart' show staffApp, nav;

void main() {
  testWidgets('المدير: أداة مفتوحة من «المزيد» تحتها الشريط السفلي، واللمس يعيدك إلى التبويب', (t) async {
    await staffApp(t, role: 'owner');
    await t.tap(find.byKey(const Key('nav_more')));
    await settle(t, 4);
    await t.ensureVisible(find.byKey(const Key('tool_tickets')));
    await t.tap(find.byKey(const Key('tool_tickets')));
    await settle(t, 5);
    expect(find.byKey(const Key('app_footer')), findsOneWidget);          // شريط واحد فقط
    expect(nav('الأشخاص'), findsOneWidget);
    await t.tap(nav('الأشخاص'));
    await settle(t, 5);
    expect(find.byKey(const Key('app_footer')), findsNothing);            // رجعنا للرئيسية: لها شريطها
    expect(find.byKey(const Key('people_seg')), findsOneWidget);
    await closeApp(t);
  });
}
