import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fanni/shell/app_shell.dart';
import 'package:fanni/shell/shell_spec.dart';
import 'package:fanni/shell/segmented.dart';

void main() {
  shellBarTests();
  shellSegTests();
  shellKeyTests();
  roleTests();
  guideShellTests();
  guideFlagsTests();
  test('تبويبات كل دور كما في البروتوتايب', () {
    List<String> l(String r) => shellTabs(r).map((t) => t.label).toList();
    expect(l('cust'), ['الرئيسية', 'طلباتي', 'الرسائل', 'ملفي']);
    expect(l('tech'), ['الرئيسية', 'الطلبات', 'المالية', 'الرسائل', 'فريقي', 'ملفي']);
    expect(l('shop'), ['الطلبات', 'المالية', 'الرسائل', 'فريقي', 'ملفي']);
    expect(l('sup'), ['الطلبات', 'الرسائل', 'فريقي', 'ملفي']);
    expect(l('own'), ['الطلبات', 'المالية', 'الرسائل', 'الشبكة', 'ملفي']);
    expect(l('est'), ['الطلبات', 'عمالي', 'الرسائل', 'ملفي']);
  });

  test('ملفي والرسائل في كل دور، ولا تكرار لمعرّف داخل الدور', () {
    for (final r in shellRoles) {
      final ids = shellTabs(r).map((t) => t.id).toList();
      expect(ids.toSet().length, ids.length, reason: r);
      expect(ids.contains('prof'), isTrue, reason: r);
      expect(ids.contains('msg'), isTrue, reason: r);
    }
  });

  testWidgets('الشريط السفلي يبدّل التبويب ويعرض الشارة', (tester) async {
    String? got;
    await tester.pumpWidget(MaterialApp(
      home: AppShell(
        role: 'shop',
        badges: const {'msg': 3},
        onTab: (id) => got = id,
        pages: {'msg': (_) => const Text('صفحة الرسائل')},
      ),
    ));
    expect(find.byKey(const Key('shell_empty_trip')), findsOneWidget);
    await tester.tap(find.byKey(const Key('shell_tab_msg')));
    await tester.pump();
    expect(got, 'msg');
    expect(find.text('صفحة الرسائل'), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
  });
}

void roleTests() {
  test('تحديد دور الغلاف من الجلسة', () {
    expect(shellRoleOf(shop: true, est: false, staff: false, worker: false), 'shop');
    expect(shellRoleOf(shop: false, est: true, staff: false, worker: false), 'est');
    expect(shellRoleOf(shop: false, est: false, staff: true, staffRole: 'owner', worker: false), 'own');
    expect(shellRoleOf(shop: false, est: false, staff: true, staffRole: 'area', worker: false), 'sup');
    expect(shellRoleOf(shop: false, est: false, staff: false, worker: true), 'tech');
    expect(shellRoleOf(shop: false, est: false, staff: false, worker: false), 'cust');
  });
}

void guideShellTests() {
  testWidgets('الدليل: يظهر للمحل فقط، والإصبع على «ملفي»، ويتقدم بفتح التبويب', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: AppShell(role: 'shop')));
    expect(find.byKey(const Key('guide_start')), findsOneWidget);
    await tester.tap(find.byKey(const Key('guide_start')));
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('guide_text')), findsOneWidget);
    expect(find.text('اضغط «ملفي»'), findsOneWidget);
    expect(find.byKey(const Key('guide_finger')), findsOneWidget);
    await tester.tap(find.byKey(const Key('shell_tab_prof')));
    await tester.pump();
    await tester.pump();
    expect(find.text('افتح «فريقي»'), findsOneWidget);
    await tester.tap(find.byKey(const Key('guide_end')));
    await tester.pump();
    expect(find.byKey(const Key('guide_text')), findsNothing);
  });

  testWidgets('العميل لا يرى زر الدليل', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: AppShell(role: 'cust')));
    expect(find.byKey(const Key('guide_start')), findsNothing);
  });
}

void guideFlagsTests() {
  testWidgets('الدليل يتقدم بعلامات الخادم (دعوة مرسلة ثم فيديو)', (tester) async {
    var flags = <String>{};
    await tester.pumpWidget(MaterialApp(home: AppShell(role: 'shop', flagsLoader: () async => flags)));
    await tester.tap(find.byKey(const Key('guide_start')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('shell_tab_prof')));
    await tester.pump();
    await tester.pump();
    await tester.tap(find.byKey(const Key('shell_tab_team')));
    await tester.pump();
    await tester.pump();
    expect(find.text('أرسل دعوة'), findsOneWidget);
    flags = {'invited'};
    await tester.pump(const Duration(seconds: 6));
    await tester.pump();
    await tester.pump();
    expect(find.text('أرسل الفيديو'), findsOneWidget);
    flags = {'invited', 'video'};
    await tester.pump(const Duration(seconds: 6));
    await tester.pump();
    await tester.pump();
    expect(find.text('🌱 شجرتك تنمو'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}

void shellBarTests() {
  test('الشريط الموحّد: للرسائل والطلبات لا للخريطة ولا لما له شريط', () {
    expect(shellNeedsBar('cust', 'msg'), true);
    expect(shellNeedsBar('tech', 'ord'), true);
    expect(shellNeedsBar('shop', 'team'), true);
    expect(shellNeedsBar('sup', 'team'), true);
    expect(shellNeedsBar('tech', 'team'), true);
    expect(shellNeedsBar('est', 'team'), true);
    expect(shellNeedsBar('own', 'team'), true);
    expect(shellNeedsBar('cust', 'home'), true);
    expect(shellNeedsBar('tech', 'fin'), true);
    expect(shellNeedsBar('shop', 'fin'), true);
    expect(shellNeedsBar('cust', 'prof'), true);
    expect(shellNeedsBar('tech', 'prof'), true);
    expect(shellNeedsBar('own', 'prof'), true);
  });
}

void shellSegTests() {
  testWidgets('مبدّل الأقسام يبدّل المحتوى', (t) async {
    await t.pumpWidget(MaterialApp(home: Scaffold(body: ShSegmented(labels: const ['أ', 'ب'], pages: [(_) => const Text('صفحة أ'), (_) => const Text('صفحة ب')]))));
    expect(find.text('صفحة أ'), findsOneWidget);
    await t.tap(find.byKey(const Key('seg_1')));
    await t.pump();
    expect(find.text('صفحة ب'), findsOneWidget);
  });
}

void shellKeyTests() {
  testWidgets('تبويبان من نوع صفحة واحد لا يتشاركان الحالة', (t) async {
    await t.pumpWidget(MaterialApp(home: AppShell(role: 'est', pages: {
      'req': (_) => const _Counter(label: 'أ'),
      'team': (_) => const _Counter(label: 'ب'),
    })));
    await t.tap(find.text('+'));
    await t.pump();
    expect(find.text('أ:1'), findsOneWidget);
    await t.tap(find.text('عمالي'));
    await t.pump();
    expect(find.text('ب:0'), findsOneWidget, reason: 'حالة التبويب الأول لا تتسرب للثاني');
  });
}

class _Counter extends StatefulWidget {
  final String label;
  const _Counter({required this.label});
  @override
  State<_Counter> createState() => _CounterState();
}

class _CounterState extends State<_Counter> {
  int n = 0;
  @override
  Widget build(BuildContext context) => Column(children: [Text('${widget.label}:$n'), TextButton(onPressed: () => setState(() => n++), child: const Text('+'))]);
}
