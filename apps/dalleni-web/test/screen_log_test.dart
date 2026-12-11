// مراقبة النسخة التجريبية: كل ضغطة تُسجَّل بنص ما لُمس، ولقطة الشاشة تُرفع للخادم (للتشخيص عن بُعد)
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/screen_log.dart';
import 'helpers.dart';

void main() {
  testWidgets('النسخة التجريبية: الضغطة تُسجَّل بنص الزر، واللقطة تُرفع PNG صالحاً', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/screen-log', {'ok': true});
    server.json('POST', '/api/screen-shot', {'ok': true});
    ScreenLog.version.value = '1.6.2-t';
    await t.pumpWidget(MaterialApp(home: RepaintBoundary(key: ScreenLog.boundary, child: Scaffold(body: Center(child: FilledButton(onPressed: () {}, child: const Text('احفظ')))))));
    GestureBinding.instance.pointerRouter.addGlobalRoute(ScreenLog.onPointer);
    await t.tap(find.text('احفظ'));
    await t.pump();
    GestureBinding.instance.pointerRouter.removeGlobalRoute(ScreenLog.onPointer);
    final taps = server.where('POST', '/api/screen-log');
    expect(taps, isNotEmpty);
    expect(((taps.first.$3['texts']) as List).first, contains('👆 احفظ'));
    await t.runAsync(() => ScreenLog.shot('اختبار', force: true));
    final shots = server.where('POST', '/api/screen-shot');
    expect(shots, hasLength(1));
    final png = base64Decode(shots.single.$3['png'] as String);
    expect(png.sublist(0, 4), [0x89, 0x50, 0x4E, 0x47]);        // ترويسة PNG
    expect(shots.single.$3['why'], 'اختبار');
    ScreenLog.version.value = null;
    await t.pump(const Duration(seconds: 2));   // يمرّ مؤقت اللقطة اللاحقة بعد الضغطة
    await closeApp(t);
  });

  testWidgets('النسخة العادية: لا لقطات ولا تسجيل', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/screen-shot', {'ok': true});
    ScreenLog.version.value = null;
    await t.pumpWidget(MaterialApp(home: RepaintBoundary(key: ScreenLog.boundary, child: const Scaffold(body: Text('س')))));
    await t.runAsync(() => ScreenLog.shot('x', force: true));
    expect(server.where('POST', '/api/screen-shot'), isEmpty);
    await closeApp(t);
  });

  testWidgets('عين معلم: لقطة المشكلة بموافقته فقط، ولا شيء قبلها (2026-12-11)', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/screen-shot', {'ok': true});
    await t.pumpWidget(MaterialApp(home: RepaintBoundary(key: ScreenLog.boundary, child: const Scaffold(body: Text('س')))));
    ScreenLog.consent.value = false;
    await t.runAsync(() async { ScreenLog.problem('شاشة فارغة: أ'); await Future<void>.delayed(const Duration(seconds: 1)); });
    expect(server.where('POST', '/api/screen-shot'), isEmpty, reason: 'بلا موافقة لا لقطة');
    ScreenLog.consent.value = true;
    await t.runAsync(() async { ScreenLog.problem('شاشة فارغة: ب'); await Future<void>.delayed(const Duration(seconds: 2)); });
    final s = server.where('POST', '/api/screen-shot').single.$3;
    expect(s['problem'], true);
    expect(s['why'], 'شاشة فارغة: ب');
    ScreenLog.consent.value = false;
    await closeApp(t);
  });

  testWidgets('عين معلم: تُسأل الموافقة مرة على الرئيسية وتُحفظ في حسابه', (t) async {
    await setupApp(t, user: me());
    server.json('POST', '/api/me/rec', {'ok': true, 'recOk': true});
    server.json('POST', '/api/screen-log', {'ok': true});
    server.json('POST', '/api/screen-shot', {'ok': true});
    final nav = GlobalKey<NavigatorState>();
    final u = <String, dynamic>{'id': 'u1', 'recOk': null};
    ScreenLog.session0 = () => u;
    await t.pumpWidget(MaterialApp(navigatorKey: nav, home: const Scaffold(body: Text('الرئيسية'))));
    ScreenLog.syncConsent(nav);
    await t.pump(const Duration(seconds: 26));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('eye_consent')), findsOneWidget);
    await t.tap(find.byKey(const Key('eye_yes')));
    await t.pumpAndSettle();
    expect(server.where('POST', '/api/me/rec').single.$3['on'], true);
    expect(ScreenLog.consent.value, true);
    expect(u['recOk'], true);
    expect(ScreenLog.version.value, '', reason: 'بدأ التصوير');
    ScreenLog.syncConsent(nav);
    await t.pump(const Duration(seconds: 26));
    expect(find.byKey(const Key('eye_consent')), findsNothing, reason: 'لا يُسأل ثانية');
    ScreenLog.consent.value = false;
    ScreenLog.stop();
    ScreenLog.session0 = null;
    await closeApp(t);
  });

  testWidgets('آيفون: لا لقطات صور إطلاقاً (كانت تُعطب الرسم: شاشات صفراء)', (t) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    await setupApp(t, user: me());
    server.json('POST', '/api/screen-shot', {'ok': true});
    await t.pumpWidget(MaterialApp(home: RepaintBoundary(key: ScreenLog.boundary, child: const Scaffold(body: Text('س')))));
    ScreenLog.version.value = '';
    ScreenLog.consent.value = true;
    await t.runAsync(() async { await ScreenLog.shot('x', force: true); ScreenLog.problem('شاشة فارغة: ج'); await Future<void>.delayed(const Duration(seconds: 2)); });
    expect(server.where('POST', '/api/screen-shot'), isEmpty);
    ScreenLog.version.value = null;
    ScreenLog.consent.value = false;
    debugDefaultTargetPlatformOverride = null;
    await closeApp(t);
  });
}
