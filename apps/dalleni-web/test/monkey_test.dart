import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/main.dart';
import 'helpers.dart';

/// ضغط عشوائي (monkey) بذرة ثابتة على التطبيق كاملاً لكل دور: لا استثناء ولا انهيار مهما ضغطنا.
/// الخادم الوهمي يردّ 404 لما لم يُسجَّل، فيُختبر أيضاً تحمّل الأخطاء.
void main() {
  final roles = <String, (Map<String, dynamic>?, bool, bool)>{
    'زائر': (null, false, false),
    'عميل': (me(role: 'customer'), false, false),
    'فني': (me(role: 'worker', worker: worker()), false, true),
    'مالك': (me(role: 'customer', staff: {'role': 'owner'}), true, false),
    'مشرف': (me(role: 'customer', staff: {'role': 'supervisor'}), true, false),
  };
  roles.forEach((name, cfg) {
    for (final seed in [1, 2, 3]) {
      testWidgets('monkey $name seed=$seed: 120 ضغطة بلا استثناء', (t) async {
        await setupApp(t, user: cfg.$1, staffMode: cfg.$2, workerMode: cfg.$3);
        server.json('GET', '/api/me', cfg.$1 ?? {});
        server.json('GET', '/api/coverage', coverage());
        server.json('GET', '/api/requests/active', {'request': null});
        await openApp(t);
        final rnd = Random(seed);
        final size = t.view.physicalSize / t.view.devicePixelRatio;
        for (var i = 0; i < 120; i++) {
          final p = Offset(rnd.nextDouble() * size.width, rnd.nextDouble() * size.height);
          await t.tapAt(p);
          await t.pump(const Duration(milliseconds: 150));
          final ex = t.takeException();
          expect(ex, isNull, reason: 'ضغطة #$i عند $p: $ex');
          if (rnd.nextInt(9) == 0) { await t.state<NavigatorState>(find.byType(Navigator).first).maybePop(); await t.pump(const Duration(milliseconds: 100)); }
        }
        await closeApp(t);
      });
    }
  });
}
