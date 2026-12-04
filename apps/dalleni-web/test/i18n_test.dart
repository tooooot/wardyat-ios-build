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

  test('قوالب المتغيرات: تُطابق النص المُركَّب وتُبدّل القيم وتترجم القيم النصية', () {
    I18n.lang.value = 'en';
    expect(I18n.t('منذ 5 د'), '5 min ago');
    expect(I18n.t('3 متصل من 7'), '3 online of 7');
    expect(I18n.t('أضف المحل 2 من 3'), 'Add shop 2 of 3');
    expect(I18n.t('طلب مكيفات'), 'Order: Air conditioners');
    I18n.lang.value = 'ur';
    expect(I18n.t('أضف المحل 2 من 3'), 'دکان 2 از 3 شامل کریں');
    expect(I18n.t('منذ 12 س'), '12 گھنٹے پہلے');
    expect(I18n.t('كلام مركّب بلا قالب 5'), 'كلام مركّب بلا قالب 5');
    expect(I18n.t('حوّلتَ 120 ريال إلى ماهر؟'), 'کیا آپ نے ماهر کو 120 ریال بھیجے؟');
    I18n.lang.value = 'en';
    expect(I18n.t('وصلك 4 عروض'), 'You got 4 offers');
    expect(I18n.t('على بعد 2.5 كم · يصل خلال نحو 9 دقيقة'), '2.5 km away · arrives in about 9 min');
    expect(I18n.t('ماهر · له 40 ريال'), 'ماهر · Due 40 SAR');
    expect(I18n.t('حي الجود فيه 3 محلات بلا مشرف'), 'حي الجود has 3 shops without a supervisor');
    expect(I18n.t('دخلك من الحي: 30 ريال'), 'Your income from the neighborhood: 30 SAR');
    I18n.lang.value = 'ar';
    expect(I18n.t('منذ 5 د'), 'منذ 5 د');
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
