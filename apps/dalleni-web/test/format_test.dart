import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/customer_shell.dart';
import 'package:fanni/ui/prices_tab.dart';
import 'package:fanni/ui/worker_home.dart';
import 'package:fanni/ui/account.dart';

void main() {
  test('الوقت النسبي: اليوم وأمس وتاريخ مقروء بساعة 12', () {
    final now = DateTime(2026, 11, 8, 14, 0);
    expect(relWhen(DateTime(2026, 11, 8, 18, 36).millisecondsSinceEpoch, now), 'اليوم 6:36 م');
    expect(relWhen(DateTime(2026, 11, 7, 11, 46).millisecondsSinceEpoch, now), 'أمس 11:46 ص');
    expect(relWhen(DateTime(2026, 11, 8, 0, 5).millisecondsSinceEpoch, now), 'اليوم 12:05 ص');
    expect(relWhen(DateTime(2026, 10, 3, 9, 0).millisecondsSinceEpoch, now), '3 أكتوبر');
    expect(relWhen(DateTime(2025, 12, 31, 9, 0).millisecondsSinceEpoch, now), '31 ديسمبر 2025');
  });

  test('نحو العدد: فني/أعمال', () {
    expect(verifiedTechs(1), 'فني واحد موثّق');
    expect(verifiedTechs(2), 'فنيان موثّقان');
    expect(verifiedTechs(5), '5 فنيين موثّقين');
    expect(verifiedTechs(12), '12 فنياً موثّقاً');
    expect(jobsDone(0), 'لا أعمال منجزة بعد');
    expect(jobsDone(1), 'عمل واحد منجز');
    expect(jobsDone(15), '15 عملاً منجزاً');
    expect(jobsDone(7), '7 أعمال منجزة');
  });

  test('الجوال بالشكل المحلي', () {
    expect(localPhone('966500009911'), '0500009911');
    expect(localPhone('97150000000'), '+97150000000');
  });
}
