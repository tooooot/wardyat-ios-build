// «الرسائل»: صندوق واحد: راسلنا مثبّتة، غير المقروء، والشكوى التي عليّ دورها تفتح ملف الإجراء
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/messages.dart';
import 'helpers.dart';

void main() {
  testWidgets('القائمة الموحّدة: مثبّتة، شارات، فلاتر، وفتح المحادثة أو ملف الإجراء', (t) async {
    await setupApp(t, user: me());
    final now = DateTime.now().millisecondsSinceEpoch;
    server.json('GET', '/api/me/inbox', {
      'items': [
        {'key': 'support', 'kind': 'support', 'pinned': true, 'title': 'راسلنا', 'sub': 'تفضلي', 'at': now, 'unread': 1, 'open': 'support'},
        {'key': 'r:r2', 'kind': 'request', 'requestId': 'r2', 'title': 'هند ← سالم · مكيفات', 'sub': 'رجع', 'at': now, 'unread': 0, 'complaint': {'open': true, 'mine': true, 'text': 'عليك الدور'}},
        {'key': 'r:r1', 'kind': 'request', 'requestId': 'r1', 'title': 'مكيفات · سالم', 'sub': 'سالم: أبشري', 'at': now - 86400000, 'unread': 2},
      ],
      'counts': {'unread': 2, 'turn': 1},
    });
    server.json('POST', '/api/me/inbox/seen', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: MessagesView())));
    await settle(t, 3);
    expect(find.text('راسلنا'), findsOneWidget);
    expect(find.text('عليك الدور'), findsOneWidget);
    expect(find.text('2'), findsOneWidget, reason: 'شارة غير المقروء');
    expect(inboxBadge.value, 3);
    await t.tap(find.byKey(const Key('inbox_f_turn'))); await t.pump();
    expect(find.text('راسلنا'), findsNothing); expect(find.byKey(const Key('inbox_r:r2')), findsOneWidget);
    await t.tap(find.byKey(const Key('inbox_f_unread'))); await t.pump();
    expect(find.byKey(const Key('inbox_r:r1')), findsOneWidget); expect(find.byKey(const Key('inbox_r:r2')), findsNothing);
    await t.tap(find.byKey(const Key('inbox_f_all'))); await t.pump();
    await t.tap(find.byKey(const Key('inbox_r:r1'))); await settle(t, 2);
    expect(server.where('POST', '/api/me/inbox/seen').any((x) => x.$3['key'] == 'r:r1'), isTrue);
    await closeApp(t);
  });

  testWidgets('الرسائل بشكل الغلاف: بحث وقائمة في بطاقة بلا فلاتر للعميل', (t) async {
    await setupApp(t, user: me());
    final now = DateTime.now().millisecondsSinceEpoch;
    server.json('GET', '/api/me/inbox', {
      'items': [
        {'key': 'support', 'kind': 'support', 'pinned': true, 'title': 'راسلنا', 'sub': 'تفضلي', 'at': now, 'unread': 0, 'open': 'support'},
        {'key': 'r:r1', 'kind': 'request', 'requestId': 'r1', 'title': 'مكيفات · سالم', 'sub': 'أبشر', 'at': now, 'unread': 2},
      ],
      'counts': {'unread': 2, 'turn': 0},
    });
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: MessagesView(shell: true, chips: false))));
    await settle(t, 3);
    expect(find.byKey(const Key('inbox_search')), findsOneWidget);
    expect(find.byKey(const Key('inbox_f_turn')), findsNothing);
    expect(find.text('راسلنا'), findsOneWidget);
    await t.enterText(find.byKey(const Key('inbox_search')), 'سالم');
    await t.pump();
    expect(find.text('راسلنا'), findsNothing);
    expect(find.byKey(const Key('inbox_r:r1')), findsOneWidget);
  });

  testWidgets('الرسائل: صف مشرف الحي ومسؤولي الحرف للعميل', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/inbox', {'items': [], 'counts': {'unread': 0, 'turn': 0}});
    server.json('GET', '/api/me/directory', {
      'sup': {'name': 'مشرف التجربة', 'district': 'حي التجربة'},
      'leads': [{'craft': 'plumbing', 'craftName': 'سباكة', 'shop': 'محل النور'}],
    });
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: MessagesView(shell: true, chips: false, dirRow: true))));
    await settle(t, 3);
    expect(find.text('مشرف حيّك ومسؤولو الحرف'), findsOneWidget);
    expect(find.byKey(const Key('dir_sup')), findsOneWidget);
    expect(find.text('مسؤول سباكة'), findsOneWidget);
    await t.tap(find.text('مسؤول سباكة'));
    await t.pumpAndSettle();
    expect(find.text('محل النور'), findsOneWidget);
  });
}
