// «مهمة مهمة» للمالك: مهمة واحدة بما حدث والمطلوب وزر الحل، والتالية بعد الحل، والقائمة مطوية
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/ui/today.dart';
import 'package:fanni/ui/task_flow.dart';
import 'package:fanni/ui/net/control_screen.dart' show ControlScreen;
import 'helpers.dart';

Map<String, dynamic> _close = {'id': 'req:q1', 'sev': 'critical', 'what': 'أم سارة تنتظر سباكة في حي النزهة', 'why': 'طلبها بلا فني منذ 3 أيام', 'todo': 'أغلق الطلب ثم اتصل بها واعتذر',
  'fix': {'label': 'أغلق الطلب', 'op': 'post', 'path': '/api/admin/requests/q1/close', 'done': 'أُغلق الطلب'}, 'alts': [{'label': 'اتصل بالعميل', 'op': 'call', 'phone': '966555000001'}]};
Map<String, dynamic> _sup = {'id': 'sup:v1', 'sev': 'warn', 'what': 'المشرف أبو خالد لم يرتبط', 'why': 'لم يفتح الرابط', 'todo': 'ذكّره برسالة قصيرة',
  'fix': {'label': 'ذكّره بالواتساب', 'op': 'wa', 'url': 'https://wa.me/966555000009?text=x', 'mark': {'path': '/api/admin/tasks/mark', 'body': {'invite': 'v1', 'how': 'wa'}}}, 'alts': []};
Map<String, dynamic> _msg = {'id': 'support:c2', 'sev': 'warn', 'what': 'أبو فهد كتب للإدارة', 'why': '«متى يجي الفني؟»', 'todo': 'ردّ عليه',
  'fix': {'label': 'أرسل الرد', 'op': 'reply', 'path': '/api/admin/support/c2', 'quick': ['نتابع طلبك الآن']}, 'alts': []};

void main() {
  testWidgets('مهمة واحدة وحلها بضغطة، ثم التالية، ولاحقاً تؤخرها، والقائمة الكاملة مطوية', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/actions', {'cards': [
      {'key': 'waiting', 'icon': 'assignment_late', 'title': 'أم سارة ينتظر سباكة', 'count': 1, 'go': 'expansion', 'sev': 'critical', 'tops': [], 'req': {'id': 'q1'}},
      {'key': 'sup_stalled', 'icon': 'hourglass_bottom', 'title': 'مشرفون لم يرتبطوا', 'count': 1, 'go': 'follow', 'sev': 'warn', 'tops': []},
      {'key': 'support', 'icon': 'forum', 'title': 'رسائل', 'count': 1, 'go': 'support', 'sev': 'warn', 'tops': []},
    ]});
    server.json('GET', '/api/admin/tasks', {'items': [_close, _sup, _msg]});
    server.json('POST', '/api/admin/requests/q1/close', {'ok': true});
    server.json('POST', '/api/admin/tasks/mark', {'ok': true});
    server.json('POST', '/api/admin/support/c2', {'ok': true});
    await t.pumpWidget(MaterialApp(home: Scaffold(body: TodayView(onGo: (_) {}, secretary: true))));
    await settle(t, 4);
    expect(find.byKey(const Key('task_flow')), findsOneWidget);
    expect(find.byKey(const Key('secretary_title')), findsOneWidget);
    expect(find.text('المهمة 1 من 3'), findsOneWidget);
    expect(find.text('أم سارة تنتظر سباكة في حي النزهة'), findsOneWidget);
    expect(find.text('أغلق الطلب ثم اتصل بها واعتذر'), findsOneWidget);
    expect(find.byKey(const Key('act_waiting')), findsNothing);   // القائمة مطوية
    expect(find.byKey(const Key('today_all')), findsOneWidget);
    // البدائل مخفية حتى تُطلب
    expect(find.text('اتصل بالعميل'), findsNothing);
    await t.tap(find.byKey(const Key('task_alts')));
    await settle(t, 2);
    expect(find.text('اتصل بالعميل'), findsOneWidget);
    // «لاحقاً» تؤخرها ولا تحلّها
    await t.tap(find.byKey(const Key('task_later')));
    await settle(t, 2);
    expect(find.text('المشرف أبو خالد لم يرتبط'), findsOneWidget);
    expect(server.where('POST', '/api/admin/requests/q1/close'), isEmpty);
    // الواتساب: تُفتح الرسالة الجاهزة ويُسجَّل التذكير، فتأتي التالية
    server.json('GET', '/api/admin/tasks', {'items': [_close, _msg]});
    await t.tap(find.byKey(const Key('task_fix')));
    await settle(t, 4);
    expect(launched, contains('https://wa.me/966555000009?text=x'));
    expect(server.where('POST', '/api/admin/tasks/mark').single.$3, {'invite': 'v1', 'how': 'wa'});
    expect(find.text('المهمة 2 من 3'), findsOneWidget);
    expect(find.text('أبو فهد كتب للإدارة'), findsOneWidget);   // المؤجلة تبقى آخر القائمة
    // الرد في المكان بجملة جاهزة
    await t.tap(find.text('نتابع طلبك الآن'));
    server.json('GET', '/api/admin/tasks', {'items': [_close]});
    await t.tap(find.byKey(const Key('task_fix')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/support/c2').single.$3, {'text': 'نتابع طلبك الآن'});
    // الأخيرة: الحل بعد التأكيد
    expect(find.text('أم سارة تنتظر سباكة في حي النزهة'), findsOneWidget);
    server.json('GET', '/api/admin/tasks', {'items': []});
    await t.tap(find.byKey(const Key('task_fix')));
    await settle(t, 4);
    expect(server.where('POST', '/api/admin/requests/q1/close'), hasLength(1));
    await closeApp(t);
  });

  testWidgets('السكرتير: صورة الإيصال في البطاقة، وصفحة لا بد منها يرافقك فيها شريط المطلوب حتى «انتهيت»', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/actions', {'cards': [{'key': 'payments', 'icon': 'payments', 'title': 'حوالات', 'count': 1, 'go': 'finance', 'sev': 'critical', 'tops': []}]});
    server.json('GET', '/api/admin/tasks', {'items': [
      {'id': 'pay:y1', 'sev': 'critical', 'what': 'حوالة 50 ريال من وليد', 'why': '', 'todo': 'قارن الإيصال بحسابك', 'imageJson': '/api/admin/payments/y1/receipt',
        'fix': {'label': 'وصل المبلغ، أكّده', 'op': 'post', 'path': '/api/admin/payments/y1/confirm'}, 'alts': []},
      {'id': 'card:post', 'sev': 'warn', 'what': 'منشورات تنتظر نشرك', 'why': '', 'todo': 'انشر منشور اليوم', 'fix': {'label': 'افتح المنشورات', 'op': 'open', 'go': 'posts'}, 'alts': []},
    ]});
    server.json('GET', '/api/admin/payments/y1/receipt', {'image': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='});
    final went = <String>[];
    // بإعداد الأزرار نفسه في التطبيق (عرض لا نهائي): بدونه نجح الاختبار وظهرت الشاشات الصفراء عند المستخدمين
    await t.pumpWidget(MaterialApp(theme: ThemeData(filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52))), snackBarTheme: const SnackBarThemeData(showCloseIcon: true)),
        home: Scaffold(body: TodayView(onGo: went.add, secretary: true))));
    await settle(t, 4);
    expect(find.byKey(const Key('task_image')), findsOneWidget);
    await t.tap(find.byKey(const Key('task_later')));
    await settle(t, 2);
    await t.tap(find.byKey(const Key('task_fix')));
    await settle(t, 2);
    expect(went, ['posts']);
    expect(find.byKey(const Key('secretary_banner')), findsOneWidget);
    expect(find.text('انشر منشور اليوم'), findsWidgets);
    // لا يغطي الصفحة: كان يتمدد فوق الشاشة كلها بلون كريمي (الشاشات الصفراء)
    expect(t.getSize(find.byKey(const Key('secretary_banner'))).height, lessThan(320));   // الشاشة كلها ~600؛ خط الاختبار أعرض من الحقيقي
    expect(t.takeException(), isNull, reason: 'الشريط يُرسم بلا خطأ تخطيط');
    t.widget<FilledButton>(find.byKey(const Key('secretary_back'))).onPressed!();
    await settle(t, 2);
    expect(find.byKey(const Key('secretary_banner')), findsNothing);
    await closeApp(t);
  });

  testWidgets('«اطّلع قبل القرار»: الطلب كاملاً وملف الفني، ثم الرجوع لنفس البطاقة', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/actions', {'cards': [{'key': 'waiting', 'icon': 'assignment_late', 'title': 'أم سارة ينتظر سباكة', 'count': 1, 'go': 'expansion', 'sev': 'critical', 'tops': [], 'req': {'id': 'q1'}}]});
    server.json('GET', '/api/admin/tasks', {'items': [{..._close, 'look': [
      {'label': 'الطلب كاملاً', 'icon': 'receipt', 'go': 'case:q1'},
      {'label': 'ملف الفني: سالم', 'icon': 'engineering', 'go': 'person:worker:w1:سالم'},
    ]}]});
    server.json('GET', '/api/admin/control/worker/w1', {'name': 'سالم', 'status': 'active', 'actions': [], 'holds': [], 'replacements': [], 'log': [], 'decisions': []});
    await t.pumpWidget(MaterialApp(home: Scaffold(body: TodayView(onGo: (_) {}, secretary: true))));
    await settle(t, 4);
    expect(find.byKey(const Key('task_look_h')), findsOneWidget);
    expect(find.text('ملف الفني: سالم'), findsOneWidget);
    await t.tap(find.byKey(const Key('task_look_1')));
    await settle(t, 2);
    expect(find.byType(ControlScreen), findsOneWidget, reason: 'ملف الفني فوق البطاقة');
    Navigator.of(t.element(find.byType(ControlScreen))).pop();
    await settle(t, 2);
    expect(find.byKey(const Key('task_flow')), findsOneWidget, reason: 'رجع لنفس البطاقة');
    expect(find.text('المهمة 1 من 1'), findsOneWidget);
    await closeApp(t);
  });

  testWidgets('السكرتير لا يختفي: يظهر ولو تعذّر جلب البنود أو فرغت، وعند تعذّر المهام بطاقة «أعد الآن» (2026-12-11)', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/actions', {'error': 'تعذّر'}, status: 500);
    server.json('GET', '/api/admin/tasks', {'items': [_close]});
    await t.pumpWidget(MaterialApp(home: Scaffold(body: TodayView(onGo: (_) {}, secretary: true))));
    await settle(t, 4);
    expect(find.byKey(const Key('task_flow')), findsOneWidget, reason: 'البنود تعذّرت والسكرتير باقٍ');
    server.json('GET', '/api/admin/actions', {'cards': []});
    await t.pump(const Duration(seconds: 21));
    await settle(t, 4);
    expect(find.byKey(const Key('task_flow')), findsOneWidget, reason: 'البنود فارغة والسكرتير باقٍ');
    expect(find.byKey(const Key('today_empty')), findsNothing, reason: 'لا «كل شيء تمام» ومهمة تنتظر');
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('تعذّر جلب المهام: بطاقة «أعد الآن» بدل الاختفاء، والضغط يجلبها', (t) async {
    await setupApp(t, user: me());
    server.json('GET', '/api/admin/actions', {'cards': []});
    server.json('GET', '/api/admin/tasks', {'error': 'x'}, status: 500);
    await t.pumpWidget(MaterialApp(home: Scaffold(body: TodayView(onGo: (_) {}, secretary: true))));
    await settle(t, 4);
    expect(find.byKey(const Key('tasks_offline')), findsOneWidget);
    server.json('GET', '/api/admin/tasks', {'items': [_close]});
    await t.tap(find.byKey(const Key('tasks_retry')));
    await settle(t, 4);
    expect(find.byKey(const Key('task_flow')), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('الفني: «أرسل السبب» في البطاقة المختصرة يفتح الأسباب الجاهزة بضغطة، و«أخرى» تُكتب (شكوى صبا 2026-12-11)', (t) async {
    await setupApp(t, user: me());
    final j = {'id': 'wjust:q9', 'sev': 'critical', 'what': 'سُحب منك طلب العميل لتأخرك', 'why': 'سباكة', 'todo': 'اختر السبب',
      'fix': {'label': 'أرسل السبب', 'op': 'reply', 'path': '/api/worker/requests/q9/justify', 'quick': ['تعطلت سيارتي', 'ظرف عائلي طارئ'], 'hint': 'أخرى: اكتب السبب', 'done': 'وصل سببك'}, 'alts': []};
    server.json('GET', '/api/worker/tasks', {'items': [j]});
    server.json('POST', '/api/worker/requests/q9/justify', {'ok': true});
    await t.pumpWidget(MaterialApp(home: Scaffold(body: TaskFlow(onGo: (_) {}, compact: true, path: '/api/worker/tasks'))));
    await settle(t, 4);
    await t.tap(find.byKey(const Key('task_fix')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('task_reply_sheet')), findsOneWidget, reason: 'لا رسالة بلا إجراء');
    server.json('GET', '/api/worker/tasks', {'items': []});
    await t.tap(find.byKey(const Key('task_quick_0')));
    await settle(t, 4);
    expect(server.where('POST', '/api/worker/requests/q9/justify').single.$3['text'], 'تعطلت سيارتي');
    await closeApp(t);
  });
}
