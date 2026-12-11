// تقرير ما يُرسم: يكشف المساحة الملوّنة التي تغطي الشاشة ولونها، وعدد النصوص (شاشات صبا الصفراء 2026-12-11)
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/paint_report.dart';

void main() {
  testWidgets('مساحة صفراء تغطي الشاشة بلا نص تظهر في التقرير بلونها ونسبتها', (t) async {
    await t.pumpWidget(const Directionality(textDirection: TextDirection.rtl, child: ColoredBox(color: Color(0xFFFFD13C), child: SizedBox.expand())));
    final r = PaintReport.build()!;
    expect(r, contains('#FFD13C'));
    expect(r, contains('100%'));
    expect(r, contains('نص=0'));
  });

  testWidgets('شاشة عادية: النصوص تُعدّ ولا تُرسل كلماتها', (t) async {
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: Text('سر العميل'))));
    final r = PaintReport.build()!;
    expect(r, contains('نص=1'));
    expect(r, isNot(contains('سر العميل')));
  });
}
