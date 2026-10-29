import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/api.dart';

void main() {
  test('أسماء الحرف', () {
    expect(craftName('ac'), 'مكيفات');
    expect(craftName('plumbing'), 'سباكة');
    expect(craftName('unknown'), 'unknown');
  });
}
