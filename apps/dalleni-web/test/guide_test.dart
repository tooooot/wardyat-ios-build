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
    expect(g.current!.text, 'افتح «فريقي»');
    g.update(const GuideState(tab: 'team'));
    expect(g.current!.text, 'أرسل دعوة');
    g.update(const GuideState(tab: 'team', flags: {'invited', 'video'}));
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
    g.update(const GuideState(tab: 'team'));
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

  test('علامات الدليل من دعوات حقيقية', () {
    expect(guideFlagsFrom(null), isEmpty);
    expect(guideFlagsFrom([{'status': 'new', 'stg': {'n': 1}}]), isEmpty);
    expect(guideFlagsFrom([{'status': 'sent', 'stg': {'n': 2}}]), {'invited'});
    expect(guideFlagsFrom([{'status': 'sent', 'stg': {'n': 3}}]), {'invited', 'video'});
    expect(guideFlagsFrom([{'status': 'linked', 'stg': {'n': 6}}]), {'invited', 'video', 'joined'});
  });
}
