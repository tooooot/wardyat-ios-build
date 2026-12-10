// المراسلة الخاصة داخل الطلب: صور المشاركين تفتح محادثة خاصة بشكل واتساب، والدليل قراءة فقط، والمالك يفتح محادثة كل عميل
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/case_screen.dart';
import 'package:fanni/ui/dm_screen.dart';
import 'package:fanni/ui/messages.dart';
import 'helpers.dart';

Map<String, dynamic> dmView({bool readOnly = false, bool read = false}) => {
      'peer': {'party': 't.w1', 'name': 'سالم', 'role': 'الفني'}, 'title': 'سالم', 'sub': 'الفني · خاص من طلب #r1',
      'banner': 'محادثة خاصة بينكما فقط.', 'readOnly': readOnly,
      'msgs': [
        {'id': 'd1', 'mine': true, 'from': 'c', 'text': 'الباب الخلفي لو سمحت', 'at': DateTime.now().millisecondsSinceEpoch, 'read': read},
        {'id': 'd2', 'mine': false, 'from': 't.w1', 'text': 'دقيقتين وأكون عندك', 'at': DateTime.now().millisecondsSinceEpoch},
      ],
    };

void main() {
  testWidgets('محادثة الطلب: صور المشاركين، وسطر الإجراء باسم فاعله، وضغطة الصورة تفتح الخاصة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1', {
      'id': 'r1', 'role': 'c', 'title': 'ملف #r1 · مكيفات', 'header': {'visits': 1, 'techs': 1, 'days': 1},
      'items': [{'id': 'e1', 'type': 'sys', 'ev': 'inspecting', 'actor': {'side': 't', 'name': 'سالم', 'role': 'الفني'}, 'text': 'بدأ الكشف', 'at': 2}],
      'visits': [], 'money': [], 'moneyKinds': [], 'team': [], 'canSend': true, 'canNote': false, 'calls': [], 'acts': [],
    });
    server.json('GET', '/api/me/case/r1/dm', {'me': 'c', 'people': [{'party': 't.w1', 'name': 'سالم', 'role': 'الفني', 'unread': 1}, {'party': 's', 'name': 'محل البرد', 'role': 'المحل', 'unread': 0}], 'evidence': [], 'readOnly': false});
    server.json('GET', '/api/me/case/r1/dm/t.w1', dmView());
    await t.pumpWidget(const MaterialApp(home: CaseScreen(requestId: 'r1')));
    await settle(t, 4);
    expect(find.byKey(const Key('case_people')), findsOneWidget);
    expect(find.text('محل البرد'), findsOneWidget);
    expect(find.text('سالم (الفني): '), findsNothing);
    expect(find.byKey(const Key('card_e1')), findsOneWidget, reason: 'كل إجراء له منفّذ بطاقةٌ باسمه');
    expect(find.text('نفّذه: سالم (الفني)'), findsOneWidget);
    await t.tap(find.byKey(const Key('dm_t.w1')));
    await settle(t, 4);
    expect(find.byType(DmScreen), findsOneWidget);
    expect(find.text('الباب الخلفي لو سمحت'), findsOneWidget);
    expect(find.byKey(const Key('dm_banner')), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('الخاصة: إرسال، علامتا القراءة، وقراءة فقط بعد الإغلاق', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1/dm/t.w1', dmView(read: true));
    server.json('POST', '/api/me/case/r1/dm/t.w1', dmView(read: true));
    await t.pumpWidget(const MaterialApp(home: DmScreen(requestId: 'r1', party: 't.w1')));
    await settle(t, 4);
    final ticks = t.widget<Icon>(find.byIcon(Icons.done_all));
    expect(ticks.color, const Color(0xFF34B7F1), reason: 'قرأها الفني');
    await t.enterText(find.byKey(const Key('wa_text')), 'وصلت؟');
    await t.tap(find.byKey(const Key('wa_send')));
    await settle(t, 4);
    expect(server.where('POST', '/api/me/case/r1/dm/t.w1').single.$3['text'], 'وصلت؟');
    await closeApp(t);
  });

  testWidgets('الخاصة بعد 7 أيام: قراءة فقط بلا خانة كتابة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/me/case/r1/dm/t.w1', dmView(readOnly: true));
    await t.pumpWidget(const MaterialApp(home: DmScreen(requestId: 'r1', party: 't.w1')));
    await settle(t, 4);
    expect(find.byKey(const Key('wa_readonly')), findsOneWidget);
    expect(find.byKey(const Key('wa_text')), findsNothing);
    await closeApp(t);
  });

  testWidgets('الرسائل: الخاصة تحت طلبها، وكل عميل راسلنا صفحة مستقلة', (t) async {
    await setupApp(t, user: me());
    final now = DateTime.now().millisecondsSinceEpoch;
    server.json('GET', '/api/me/inbox', {
      'items': [
        {'key': 's:u9', 'kind': 'support-user', 'userId': 'u9', 'title': 'سلمى', 'tag': 'راسلنا', 'sub': 'كم التكلفة؟', 'at': now, 'unread': 2},
        {'key': 'r:r1', 'kind': 'request', 'requestId': 'r1', 'title': 'مكيفات · سالم', 'sub': 'x', 'at': now, 'unread': 0,
          'dms': [{'key': 'd:r1:t.w1', 'kind': 'dm', 'requestId': 'r1', 'party': 't.w1', 'title': 'سالم', 'tag': 'خاص · الفني', 'sub': 'دقيقتين', 'at': now, 'unread': 1}]},
      ],
      'counts': {'unread': 2, 'turn': 0},
    });
    server.json('POST', '/api/me/inbox/seen', {'ok': true});
    server.json('GET', '/api/admin/support/u9', {'userId': 'u9', 'name': 'سلمى', 'phone': '966500000001', 'requestId': null, 'messages': [
      {'id': 's1', 'from': 'user', 'text': 'كم تكلفة تنظيف المكيف؟', 'at': now - 60000},
      {'id': 's2', 'from': 'admin', 'text': 'تبدأ من 120 ريال', 'at': now},
    ]});
    server.json('POST', '/api/admin/support/u9', {'ok': true});
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: MessagesView())));
    await settle(t, 3);
    expect(find.text('خاص · الفني'), findsOneWidget);
    await t.tap(find.byKey(const Key('inbox_f_unread'))); await t.pump();
    expect(find.byKey(const Key('inbox_r:r1')), findsOneWidget, reason: 'طلب بخاصة غير مقروءة');
    await t.tap(find.byKey(const Key('inbox_f_all'))); await t.pump();
    await t.tap(find.byKey(const Key('inbox_s:u9')));
    await settle(t, 4);
    expect(find.byType(SupportThreadScreen), findsOneWidget);
    expect(find.text('كم تكلفة تنظيف المكيف؟'), findsOneWidget);
    expect(find.text('تبدأ من 120 ريال'), findsOneWidget);
    await t.enterText(find.byKey(const Key('wa_text')), 'أهلاً');
    await t.tap(find.byKey(const Key('wa_send')));
    await settle(t, 3);
    expect(server.where('POST', '/api/admin/support/u9').single.$3['text'], 'أهلاً');
    await closeApp(t);
  });
}
