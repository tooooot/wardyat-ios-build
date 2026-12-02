// شاشات المدير المتبقية: الأحياء بزر «عيّن»، والخريطة الحية بقائمة طلباتها، واختيار المشرف بزر «شخص أعرفه»
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/net/areas.dart';
import 'package:fanni/ui/ops_more.dart';
import 'package:fanni/ui/expansion_admin.dart';
import 'helpers.dart';

void main() {
  testWidgets('الأحياء: زر «عيّن» على الحي بلا مشرف وفيه محلات بجوال، والأولوية له', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}));
    server.json('GET', '/api/admin/areas', {'total': 3, 'closed': 0, 'covered': 1, 'items': [
      {'id': 'd2', 'name': 'الروضة', 'supervisor': 'ماجد', 'closed': false, 'invited': 0, 'reachable': 0},
      {'id': 'd1', 'name': 'الصفا', 'supervisor': null, 'closed': false, 'invited': 0, 'reachable': 10},
      {'id': 'd3', 'name': 'الشاطئ', 'supervisor': null, 'closed': false, 'invited': 0, 'reachable': 0},
    ]});
    await t.pumpWidget(const MaterialApp(home: AreasScreen()));
    await settle(t, 4);
    expect(find.byKey(const Key('area_assign_d1')), findsOneWidget);
    expect(find.byKey(const Key('area_assign_d2')), findsNothing);       // له مشرف
    expect(find.byKey(const Key('area_assign_d3')), findsNothing);       // لا محلات بجوال: لا ما يُعيَّن منه
    expect(t.getTopLeft(find.byKey(const Key('area_d1'))).dy, lessThan(t.getTopLeft(find.byKey(const Key('area_d2'))).dy));   // بلا مشرف أولاً
    await closeApp(t);
  });

  testWidgets('الخريطة الحية: قائمة بالطلبات تحت الخريطة، كل سطر يفتح الطلب', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}));
    server.json('GET', '/api/admin/map', {'requests': [{'id': 'q1', 'craft': 'plumbing', 'lat': 21.6, 'lng': 39.1, 'status': 'searching'}], 'workers': [], 'shops': []});
    await t.pumpWidget(const MaterialApp(home: LiveMapScreen()));
    await settle(t, 6);
    expect(find.byKey(const Key('livemap_list')), findsOneWidget);
    expect(find.byKey(const Key('map_req_q1')), findsOneWidget);
    expect(find.textContaining('يبحث'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('غرفة التوسع: «شخص أعرفه (من جهاتي)» يفتح إضافة مشرف', (t) async {
    await setupApp(t, user: me(staff: {'role': 'owner', 'roleName': 'المالك'}));
    server.json('GET', '/api/admin/expansion', {'items': [], 'total': 0, 'hours': 72});
    server.json('GET', '/api/admin/expansion/individuals', {'items': [], 'total': 0});
    server.json('GET', '/api/admin/districts', {'districts': []});
    await t.pumpWidget(const MaterialApp(home: ExpansionAdminScreen()));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('exp_known')));
    await settle(t, 4);
    expect(find.byKey(const Key('sup_contact')), findsOneWidget);
    await closeApp(t);
  });
}
