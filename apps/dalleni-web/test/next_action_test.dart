import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/shell/next_action.dart';

void main() {
  test('إجراء العميل التالي', () {
    expect(nextAction('cust', {'status': 'open'}), isNull);
    expect(nextAction('cust', {'status': 'quoted'})!.kind, 'open');
    expect(nextAction('cust', {'status': 'awaiting_payment'})!.kind, 'open');
    expect(nextAction('cust', {'status': 'done', 'reviewed': false})!.label, 'قيّم العمل');
    expect(nextAction('cust', {'status': 'done', 'reviewed': true}), isNull);
  });
  test('إجراء الفني التالي، ولا إجراء لغيرهما', () {
    final a = nextAction('tech', {'status': 'assigned'})!;
    expect(a.kind, 'status');
    expect(a.status, 'enroute');
    expect(nextAction('tech', {'status': 'enroute'}), isNull);
    expect(nextAction('shop', {'status': 'assigned'}), isNull);
    expect(nextAction('own', {'status': 'quoted'}), isNull);
  });
}
