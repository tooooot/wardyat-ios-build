import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:fanni/ui/update_gate.dart';
import 'helpers.dart';

void main() {
  testWidgets('الحد الأدنى صفر: لا يُطلب تحديث', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/app/config', {'minUi': 0, 'androidUrl': 'a', 'iosUrl': 'i'});
    UpdateGate.needed.value = false;
    await UpdateGate.check();
    expect(UpdateGate.needed.value, false);
  });

  testWidgets('الحد الأدنى أعلى من نسخة التطبيق: شاشة تحديث بزر', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/app/config', {'minUi': kUiBuild + 1, 'androidUrl': 'https://x', 'iosUrl': 'https://y'});
    await UpdateGate.check();
    expect(UpdateGate.needed.value, true);
    await t.pumpWidget(const MaterialApp(home: UpdateScreen()));
    expect(find.byKey(const Key('update_msg')), findsOneWidget);
    expect(find.byKey(const Key('update_go')), findsOneWidget);
    UpdateGate.needed.value = false;
  });

  testWidgets('تعذّر الخادم: لا يُحجب التطبيق', (t) async {
    await setupApp(t, user: me());
    UpdateGate.needed.value = false;
    await UpdateGate.check();
    expect(UpdateGate.needed.value, false);
  });
}
