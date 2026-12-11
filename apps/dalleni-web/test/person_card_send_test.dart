// «نعم، أرسلتها» على بطاقة شخص: تسجيل «أُرسلت» يستبدل البطاقة، فلا يجوز أن يتعطل الطلب الثاني (عطل ياسين 2026-12-11)
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/net/person_card.dart';
import 'helpers.dart';

void main() {
  testWidgets('البطاقة تختفي بعد «أُرسلت» ويُسجَّل «تابعت» بلا عطل', (t) async {
    await setupApp(t, user: me());
    final shown = ValueNotifier(true);
    server.on('POST', '/api/admin/invites/v9/sent', (_) { shown.value = false; return (200, {'ok': true}); });
    server.json('POST', '/api/admin/invites/v9/follow', {'ok': true});
    var changed = 0;
    final i = {'id': 'p9', 'inviteId': 'v9', 'name': 'علي', 'state': 'new', 'wa': 'https://wa.me/966500000009?text=x'};
    await t.pumpWidget(MaterialApp(home: Scaffold(body: ValueListenableBuilder<bool>(valueListenable: shown, builder: (_, v, __) => v
        ? PersonActionCard(role: 'shop', i: i, reasons: const [], owner: true, onChanged: () async { changed++; })
        : const Text('اختفت')))));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('next_p9')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('sent_yes')));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    expect(server.where('POST', '/api/admin/invites/v9/sent'), hasLength(1));
    expect(server.where('POST', '/api/admin/invites/v9/follow'), hasLength(1), reason: 'الطلب الثاني يصل رغم زوال البطاقة');
    expect(changed, 1);
    expect(find.text('اختفت'), findsOneWidget);
    await closeApp(t);
  });
}
