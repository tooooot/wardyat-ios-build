// «ملفي» للعميل بشكل البروتوتايب: بطاقة تقدم وخطوات ✓/أكمل وخيارات الحساب
import 'package:fanni/shell/cust_profile.dart';
import 'package:fanni/shell/shell_spec.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers.dart';

void main() {
  testWidgets('ملفي للعميل: يحسب التقدم ويعرض الخيارات', (t) async {
    await setupApp(t, user: me(role: 'customer'));
    await t.pumpWidget(const MaterialApp(home: Directionality(textDirection: TextDirection.rtl, child: Scaffold(body: ShellCustProfile()))));
    await t.pump(const Duration(milliseconds: 300));
    expect(t.takeException(), isNull);
    expect(find.byKey(const Key('profile_progress')), findsOneWidget);
    expect(find.textContaining('من 3'), findsOneWidget);
    expect(find.byKey(const Key('step_photo')), findsOneWidget);
    expect(find.byKey(const Key('logout')), findsOneWidget);
    expect(find.byKey(const Key('delete_account')), findsOneWidget);
    expect(find.text('أكمل'), findsWidgets);
  });
  test('عنوان الشريط', () {
    expect(shellTitle('cust', 'ملفي'), 'ملفي · عميل');
    expect(shellTitle('tech', 'الطلبات'), 'الطلبات');
    expect(shellNeedsBar('cust', 'prof'), true);
    expect(shellNeedsBar('tech', 'prof'), false);
  });
}
