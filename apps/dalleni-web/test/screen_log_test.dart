// مراقبة النسخة التجريبية: كل ضغطة تُسجَّل بنص ما لُمس، ولقطة الشاشة تُرفع للخادم (للتشخيص عن بُعد)
import 'dart:convert';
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
}
