// «حسابي» (نقد 2026-12-10): من أنا وأين أتبع، وحالتي بسببها وزر حلّها، وسجلي، وطريقة دخولي
import 'package:fanni/ui/account.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers.dart';

void main() {
  testWidgets('حسابي يعرض الانتماء والحالة وزر حلّها والسجل', (t) async {
    await setupApp(t, user: me(role: 'worker'));
    server.json('GET', '/api/me/file', {
      'lines': ['فني سباكة في محل ريموش', 'مشرفك: max (بالنيابة)'],
      'status': {'tone': 'bad', 'text': 'استقبالك متوقف: مضى موعد فاتورتك', 'go': 'collect', 'label': 'سدّد الفاتورة'},
      'record': {'jobs': 12, 'rating': 4.6, 'late': 1, 'red': 0},
      'signIn': ['Google'],
    });
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: AccountScreen())));
    await t.pump(const Duration(seconds: 1));
    expect(find.text('فني سباكة في محل ريموش'), findsOneWidget);
    expect(find.text('مشرفك: max (بالنيابة)'), findsOneWidget);
    expect(find.byKey(const Key('my_status_go')), findsOneWidget);
    expect(find.text('سدّد الفاتورة'), findsOneWidget);
    expect(find.text('سُحب مني طلب: 1'), findsOneWidget);
    expect(find.text('تدخل بـ Google'), findsOneWidget);
  });

  testWidgets('حسابي: بطاقة الحالة تُرسم بلا خطأ مع ثيم التطبيق وزر بعبارة طويلة', (t) async {
    await setupApp(t, user: me(role: 'worker'));
    server.json('GET', '/api/me/file', {
      'lines': ['فني مكيفات في محل البرد'],
      'status': {'tone': 'warn', 'text': 'الاستقبال مطفأ', 'go': 'online', 'label': 'شغّل الاستقبال'},
      'record': {'jobs': 3, 'rating': 4.7, 'late': 0, 'red': 0},
    });
    final theme = ThemeData(filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52))));
    await t.pumpWidget(MaterialApp(theme: theme, home: const Directionality(textDirection: TextDirection.rtl, child: Scaffold(body: AccountScreen(embedded: true)))));
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull);
    expect(find.text('الاستقبال مطفأ'), findsOneWidget);
    final box = t.getSize(find.byKey(const Key('my_status')));
    expect(box.height, lessThan(120));
    expect(box.width, greaterThan(200));
  });
}
