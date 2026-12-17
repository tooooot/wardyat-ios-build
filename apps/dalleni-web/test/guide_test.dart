import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/shell/guide.dart';

void main() {
  test('الدليل يتقدم بالأفعال الحقيقية ويتخطى المنجز ويكتمل', () {
    final g = GuideController(guideSteps('shop'));
    g.start();
    expect(g.current!.text, 'اضغط «ملفي»');
    g.update(const GuideState(tab: 'orders'));
    expect(g.i, 0);
    g.update(const GuideState(tab: 'prof'));
    expect(g.current!.text, 'اعتمد بياناتك');
    g.update(const GuideState(tab: 'prof', flags: {'approved', 'priced'}));
    expect(g.current!.text, 'افتح «فريقي»');
    g.update(const GuideState(tab: 'team', flags: {'approved', 'priced', 'invited', 'video'}));
    expect(g.finished, isTrue);
    expect(g.current, isNull);
  });

  test('التخطي والإنهاء', () {
    final g = GuideController(guideSteps('sup'));
    g.start();
    g.skip();
    expect(g.i, 1);
    g.end();
    expect(g.active, isFalse);
    g.update(const GuideState(tab: 'hub'));
    expect(g.i, 1);
  });

  test('الدليل لثلاثة أدوار فقط وكل خطوة بشرح قصير', () {
    expect(guideRoles, {'tech', 'shop', 'sup'});
    for (final r in guideRoles) {
      for (final s in guideSteps(r)) {
        expect(s.meaning.length < 60, isTrue, reason: s.text);
      }
    }
  });
}
