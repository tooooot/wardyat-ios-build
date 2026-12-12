// «فريقي»: عدّاد الجيش، آخر دعوة، اقتراح واحد، وثلاثة عروض بمكوّن واحد
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/net/team_tree.dart';
import 'package:fanni/ui/net/team_person.dart';
import 'package:fanni/ui/send_invite.dart';
import 'helpers.dart';

Map<String, dynamic> data() => {
      'root': {
        'id': 'root', 'kind': 'owner', 'name': 'المالك', 'status': 'linked', 'count': 3, 'linked': 2,
        'kids': [
          {'id': 'a:s1', 'kind': 'supervisor', 'name': 'مشرف سعد', 'status': 'linked', 'count': 2, 'kids': [
            {'id': 's:1', 'kind': 'shop', 'name': 'محل النور', 'status': 'linked', 'lat': 21.5, 'lng': 39.1, 'kids': [], 'phone': '0555000111'},
            {'id': 'i:v1', 'kind': 'shop', 'name': 'محل جديد', 'status': 'stalled', 'pending': true, 'wa': 'https://wa.me/966555?text=x', 'videoWa': 'https://wa.me/966555?text=v', 'mark': '/api/admin/invites/v1/sent', 'stg': {'n': 2, 'next': {'kind': 'video', 'label': 'الفيديو التعريفي'}, 'wait': null}, 'phone': '0555', 'kids': []},
          ]},
        ],
      },
      'summary': {'total': 3, 'linked': 2, 'online': 1, 'active': 1, 'idle': 0, 'nodevice': 1, 'pending': 1, 'week': 2, 'last': {'id': 'i:v1', 'name': 'محل جديد', 'status': 'stalled', 'kind': 'shop'}, 'tip': {'text': 'ذكّر محل جديد: مضى 3 يوم على دعوته', 'id': 'i:v1'}},
    };

void main() {
  teamPersonTests();
  teamChaseTests();
  teamNextStageTests();
  testWidgets('فريقي: العدّاد وآخر دعوة والاقتراح، ثم الشجرة والقائمة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/team', data());
    await t.binding.setSurfaceSize(const Size(500, 1200));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(const MaterialApp(home: TeamTree(path: '/api/admin/team')));
    await settle(t, 3);
    expect(find.text('لديك 2 مسجَّلاً'), findsOneWidget);
    expect(find.byKey(const Key('team_legend')), findsOneWidget);
    expect(find.text('بلا جهاز 1'), findsOneWidget);
    expect(find.byKey(const Key('team_last')), findsOneWidget);
    expect(find.byKey(const Key('team_tip')), findsOneWidget);
    expect(find.byKey(const Key('tn_a:s1')), findsOneWidget);
    await t.tap(find.byKey(const Key('tn_root')).first);   // الجذر مفتوح أصلاً: الضغط يفتح إجراءاته لا يطويه
    await settle(t, 1);
    await t.tapAt(const Offset(10, 10));
    await settle(t, 1);
    await t.tap(find.text('قائمة'));
    await settle(t, 2);
    expect(find.byKey(const Key('tl_i:v1')), findsOneWidget);
    await t.tap(find.byKey(const Key('tl_i:v1')));
    await settle(t, 2);
    expect(find.byKey(const Key('team_stages')), findsOneWidget);   // نقاط المراحل الخمس
    expect(find.byKey(const Key('team_remind')), findsOneWidget);   // الرسالة التالية بحسب المرحلة
    expect(find.text('أرسل الفيديو التعريفي'), findsOneWidget);
    expect(find.byKey(const Key('team_call')), findsOneWidget);
    await closeApp(t);
  });
  testWidgets('فريقي: بلا أحد: دعوة لأول شخص', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/team', {'root': {'id': 'root', 'kind': 'owner', 'name': 'م', 'status': 'linked', 'kids': []}, 'summary': {'total': 0, 'linked': 0, 'pending': 0, 'week': 0}});
    await t.pumpWidget(const MaterialApp(home: TeamTree(path: '/api/admin/team')));
    await settle(t, 3);
    expect(find.textContaining('ادعُ أول شخص'), findsOneWidget);
    await closeApp(t);
  });
}

void teamPersonTests() {
  testWidgets('تفاصيل الشخص: إثبات التسجيل والتحكم وتغيير الدور', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/team/person/worker/w1', {'role': 'worker', 'name': 'فني مسجّل', 'phone': '966555999000', 'registered': true, 'facts': [{'k': 'حساب الدخول', 'v': 'z@example.com'}, {'k': 'الجهاز', 'v': 'Pixel 7'}], 'timeline': [{'t': 'سجّل بالرابط', 'at': '2026-12-12 10:00'}]});
    server.json('GET', '/api/admin/control/worker/w1', {'status': 'active', 'actions': [], 'items': [], 'log': []});
    await t.binding.setSurfaceSize(const Size(500, 1400));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(const MaterialApp(home: TeamPerson(role: 'worker', id: 'w1', name: 'فني مسجّل')));
    await settle(t, 3);
    expect(find.byKey(const Key('tp_registered')), findsOneWidget);
    expect(find.text('z@example.com'), findsOneWidget);
    expect(find.text('Pixel 7'), findsOneWidget);
    expect(find.byKey(const Key('tp_convert')), findsOneWidget);
    expect(find.byKey(const Key('tp_chase')), findsNothing);
    await closeApp(t);
  });
}

void teamChaseTests() {
  testWidgets('بلا جهاز: يُكمَل بدعوته نفسها لا بدعوة جديدة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/team/person/worker/w2', {'role': 'worker', 'name': 'فني بلا جهاز', 'phone': '0555777', 'registered': false, 'life': 'nodevice', 'facts': [], 'timeline': [], 'chase': {'inviteId': 'v9', 'wa': 'https://wa.me/1', 'sentAt': 1, 'openedAt': null}});
    server.json('GET', '/api/admin/control/worker/w2', {'status': 'active', 'actions': [], 'items': [], 'log': []});
    await t.binding.setSurfaceSize(const Size(500, 1400));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(const MaterialApp(home: TeamPerson(role: 'worker', id: 'w2', name: 'فني بلا جهاز')));
    await settle(t, 3);
    expect(find.byKey(const Key('tp_chase')), findsOneWidget);
    expect(find.byKey(const Key('tp_resend')), findsOneWidget);
    expect(find.textContaining('بلا جهاز: لم يدخل التطبيق'), findsOneWidget);
    await closeApp(t);
  });
}

void teamNextStageTests() {
  testWidgets('بعد إرسال رسالة الدعوة يُعرض الفيديو التعريفي فوراً', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/admin/invites/v1/sent', {'ok': true, 'next': {'kind': 'video', 'label': 'الفيديو التعريفي', 'wa': 'https://wa.me/1?text=x'}});
    late BuildContext ctx;
    await t.pumpWidget(MaterialApp(home: Builder(builder: (c) { ctx = c; return const SizedBox(); })));
    final f = offerNextStage(ctx, {'ok': true, 'next': {'kind': 'video', 'label': 'الفيديو التعريفي', 'wa': 'https://wa.me/1?text=x'}}, 'فلان', '/api/admin/invites/v1/sent');
    await t.pump(); await t.pump();
    expect(find.byKey(const Key('next_stage_dialog')), findsOneWidget);
    expect(find.textContaining('أرسل الفيديو التعريفي'), findsWidgets);
    await t.tap(find.byKey(const Key('next_stage_later')));
    await f; await closeApp(t);
  });
}
