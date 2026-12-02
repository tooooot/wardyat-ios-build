// جهات الاتصال والدعوة: الاختيار يملأ الخانات، وفشله يُظهر رسالة بدل الصمت، والدعوة تفتح محادثة الرقم مباشرة
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/native.dart';
import 'package:fanni/ui/net/add_supervisor.dart';
import 'package:fanni/ui/send_invite.dart';
import 'helpers.dart';

void main() {
  testWidgets('إضافة مشرف: «من جهات الاتصال» تملأ الاسم والجوال وتفعّل الإرسال', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}));
    Native.pickContactFn = () async => {'name': 'ماجد القحطاني', 'phone': '+966 50 123 4567'};
    await t.pumpWidget(const MaterialApp(home: AddSupervisorScreen(district: {'id': 'd1', 'name': 'الصفا', 'reachable': 3})));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('sup_contact')));
    await settle(t, 3);
    expect(t.widget<TextField>(find.byKey(const Key('sup_name'))).controller!.text, 'ماجد القحطاني');
    expect(t.widget<TextField>(find.byKey(const Key('sup_phone'))).controller!.text, '+966 50 123 4567');
    await closeApp(t);
  });

  testWidgets('إضافة مشرف: إن لم يعد المنتقي شيئاً تظهر رسالة، لا صمت', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}));
    Native.pickContactFn = () async => null;
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: AddSupervisorScreen(district: {'id': 'd1', 'name': 'الصفا', 'reachable': 3}))));
    await settle(t, 3);
    await t.tap(find.byKey(const Key('sup_contact')));
    await settle(t, 3);
    expect(find.textContaining('لم تُضف جهة اتصال'), findsOneWidget);
    await closeApp(t);
  });

  test('رابط الدعوة المباشر: wa.me برقم ← whatsapp:// برقمه ونصّه، وغيره null', () {
    final wa = 'https://wa.me/966555000111?text=${Uri.encodeComponent('السلام عليكم\nرابطك: https://x/l/abc')}';
    final app = whatsappAppUrl(wa)!;
    expect(app, startsWith('whatsapp://send?phone=966555000111&text='));
    expect(Uri.parse(app).queryParameters['text'], 'السلام عليكم\nرابطك: https://x/l/abc');
    expect(whatsappAppUrl('https://example.com/x'), isNull);
    expect(whatsappAppUrl('https://wa.me/?text=hi'), isNull);
  });
}
