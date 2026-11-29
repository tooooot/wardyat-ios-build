import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/link_bind.dart';
import 'package:fanni/api.dart';
import 'package:fanni/main.dart';
import 'helpers.dart';

void main() {
  final tok = 'a' * 32;

  testWidgets('رابط شخصي محفوظ: بعد الدخول يُربط الحساب به بلا رمز ثم يُمسح', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'تم ربط حسابك'});
    server.json('GET', '/api/me', me());
    await LinkBinder.init('/j/$tok');
    expect(LinkBinder.has, true);
    expect(await LinkBinder.flush(), 'تم ربط حسابك');
    expect(server.where('POST', '/api/link/bind').single.$3['path'], '/j/$tok');
    expect(LinkBinder.has, false);
    await LinkBinder.init(null);   // لا يعود من المحفوظ
    expect(LinkBinder.has, false);
  });

  testWidgets('رابط غير صالح لا يُحفظ، والزائر غير المسجّل لا يُرسل شيئاً', (t) async {
    await setupApp(t);
    await LinkBinder.init('/x/abc');
    expect(LinkBinder.has, false);
    await LinkBinder.init('/i/$tok');
    expect(LinkBinder.has, true);
    expect(await LinkBinder.flush(), null);
    expect(server.where('POST', '/api/link/bind'), isEmpty);
    expect(LinkBinder.has, true, reason: 'يبقى محفوظاً حتى يسجّل الدخول');
  });

  testWidgets('رابط مرفوض من الخادم يُمسح ولا يتكرر', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/link/bind', {'error': 'الرابط غير صالح'}, status: 404);
    await LinkBinder.init('/i/$tok');
    expect(await LinkBinder.flush(), null);
    expect(LinkBinder.has, false);
  });

  testWidgets('باركود المحل: لا يفرض دخولاً، ويُربط بعد الدخول بلا رمز', (t) async {
    await setupApp(t);
    await LinkBinder.init('/q/ABC123');
    expect(LinkBinder.has, true);
    expect(LinkBinder.invited, false);
    expect(await LinkBinder.flush(), isNull);                        // غير مسجّل: ينتظر
    expect(server.where('POST', '/api/link/bind'), isEmpty);
    session.user = me()['user'] as Map<String, dynamic>;
    Api.token = 't';
    server.json('POST', '/api/link/bind', {'ok': true, 'message': 'رُبطت بمحل النور'});
    server.json('GET', '/api/me', me());
    expect(await LinkBinder.flush(), 'رُبطت بمحل النور');
    expect(server.where('POST', '/api/link/bind').single.$3['path'], '/q/ABC123');
    expect(LinkBinder.has, false);
    session.user = null;
    Api.token = null;
  });
}
