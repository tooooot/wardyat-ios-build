// لغة المستخدم: الترجمة بالقاموس مع بقاء العربية أصلاً، وشاشة الاختيار تحفظها في الحساب
import 'package:flutter/material.dart' hide Text;
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/i18n/i18n.dart';
import 'package:fanni/ui/language_screen.dart';
import 'helpers.dart';

void main() {
  tearDown(() => I18n.lang.value = 'ar');

  test('الترجمة: العربية كما هي، والمترجم باللغة المختارة، وغير المترجم يبقى عربياً', () {
    expect(I18n.t('حفظ'), 'حفظ');
    I18n.lang.value = 'en';
    expect(I18n.t('حفظ'), 'Save');
    I18n.lang.value = 'ur';
    expect(I18n.t('حفظ'), 'محفوظ کریں');
    I18n.lang.value = 'bn';
    expect(I18n.t('حفظ'), 'সংরক্ষণ');
    I18n.lang.value = 'hi';
    expect(I18n.t('حفظ'), 'सहेजें');
    I18n.lang.value = 'fil';
    expect(I18n.t('حفظ'), 'I-save');
    expect(I18n.t('نص لا ترجمة له'), 'نص لا ترجمة له');
  });

  test('الاتجاه: العربية والأردية من اليمين، والبقية من اليسار', () {
    for (final l in ['ar', 'ur']) { I18n.lang.value = l; expect(I18n.rtl, isTrue, reason: l); }
    for (final l in ['en', 'bn', 'hi', 'fil']) { I18n.lang.value = l; expect(I18n.rtl, isFalse, reason: l); }
  });

  testWidgets('النص يتحدّث وحده حين تتغيّر اللغة، حتى داخل شاشة ثابتة', (t) async {
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: Center(child: Text('حفظ')))));
    expect(find.text('حفظ'), findsOneWidget);
    I18n.lang.value = 'en';
    await t.pump();
    expect(find.text('Save'), findsOneWidget);
    expect(find.text('حفظ'), findsNothing);
  });

  testWidgets('شاشة اللغة: اختيار الأردية يغيّر اللغة ويحفظها في حساب المستخدم', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/me/lang', {'ok': true, 'lang': 'ur'});
    await t.pumpWidget(const MaterialApp(home: LanguageScreen()));
    await t.pumpAndSettle();
    for (final k in ['ar', 'ur', 'bn', 'hi', 'en', 'fil']) { expect(find.byKey(Key('lang_$k')), findsOneWidget); }
    await t.tap(find.byKey(const Key('lang_ur')));
    await t.pumpAndSettle();
    expect(I18n.lang.value, 'ur');
    expect(server.where('POST', '/api/me/lang').single.$3, {'lang': 'ur'});
  });
}
