import 'package:fanni/native.dart';
import 'package:fanni/ui/link_bind.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers.dart';

void main() {
  testWidgets('زائر جهازه ارتبط بدعوة: بوابة الدخول بحسابه، وغيره يتصفح', (t) async {
    await setupApp(t);
    Native.deviceFpFn = () async => {'plat': 'ios'};
    server.json('POST', '/api/link/match', {'matches': []});
    await LinkBinder.guestCheck();
    expect(LinkBinder.gate.value, isNull);
    server.json('POST', '/api/link/match', {'matches': [], 'bound': 'apple'});
    await LinkBinder.guestCheck();
    expect(LinkBinder.gate.value, 'apple');
    LinkBinder.gate.value = null;
  });
}
