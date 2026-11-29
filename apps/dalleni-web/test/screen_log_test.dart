// النسخة التجريبية: شريطها، وما ترسله من نصوص الشاشة. النسخة العادية لا ترسل شيئاً.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/native.dart';
import 'package:fanni/screen_log.dart';
import 'helpers.dart';

void main() {
  testWidgets('العادية لا ترسل، والتجريبية ترسل ما يظهر لا ما تحته', (t) async {
    await setupApp(t);
    server.json('POST', '/api/screen-log', {'ok': true});
    Native.appInfoFn = () async => {'id': 'net.wardyat.dalleni', 'version': '1.5.1'};
    await ScreenLog.start();
    expect(ScreenLog.active, false);

    Native.appInfoFn = () async => {'id': ScreenLog.testPackage, 'version': '1.5.1-t2'};
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: Text('الشاشة الأولى'))));
    await ScreenLog.start();
    expect(ScreenLog.active, true);
    t.state<NavigatorState>(find.byType(Navigator)).push(MaterialPageRoute<void>(builder: (_) => const Scaffold(body: Text('الشاشة الثانية'))));
    await t.pumpAndSettle();
    await ScreenLog.capture();
    final sent = server.where('POST', '/api/screen-log').last.$3;
    expect(sent['texts'], contains('الشاشة الثانية'));
    expect(sent['texts'], isNot(contains('الشاشة الأولى')));
    ScreenLog.stop();
    Native.appInfoFn = () async => null;
  });
}
