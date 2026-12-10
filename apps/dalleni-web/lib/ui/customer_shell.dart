import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show session;
import 'menus.dart';
import 'customer_home.dart';
import 'request_screen.dart';
import 'services.dart';
import 'prices_tab.dart';
import 'widgets.dart';
import 'account.dart';
import 'chat.dart';
import 'case_screen.dart';
import 'notices.dart';
import 'login.dart' show needLogin;
import 'messages.dart' show MessagesTab;

/// هيكل العميل: شريط سفلي بمهمتين (الرئيسية • طلباتي)، والبروفايل والنقاط الثلاث في أعلى كل شاشة
class CustomerShell extends StatefulWidget {
  const CustomerShell({super.key});

  @override
  State<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends State<CustomerShell> {
  @override
  void initState() {
    super.initState();
    customerTab.value = 0;
    customerTab.addListener(_sync);
    _goLink();
  }

  /// رابط الويب ?go=account|support|request|chat|new|cancel|staff يفتح الشاشة المطلوبة فوق الرئيسية بعد الدخول (للمعاينة واللقطات؛ شاشات المستخدم نفسه فقط)
  void _goLink() {
    final go = Uri.base.queryParameters['go'];
    if (go == null) return;
    Future<void>.delayed(const Duration(milliseconds: 2500), () async {
      if (!mounted) return;
      final nav = Navigator.of(context);
      if (go == 'staff') { if (session.isStaff) session.setStaff(); return; }
      if (go == 'account') { nav.push(MaterialPageRoute(builder: (_) => const AccountScreen())); return; }
      if (go == 'support') { nav.push(MaterialPageRoute(builder: (_) => const ChatScreen(requestId: '', worker: false, peer: 'راسلنا', support: true))); return; }
      try {
        final id = ((await Api.get('/api/requests/active'))['request'] ?? const {})['id'];
        if (id == null || !mounted) return;
        nav.push(MaterialPageRoute(builder: (_) => RequestScreen(requestId: id.toString())));
        if (go == 'chat') nav.push(MaterialPageRoute(builder: (_) => ChatScreen(requestId: id.toString(), worker: false, peer: 'الفني')));
      } catch (_) {}
    });
  }

  @override
  void dispose() {
    customerTab.removeListener(_sync);
    super.dispose();
  }

  void _sync() { if (mounted) setState(() {}); }

  @override
  Widget build(BuildContext context) {
    final i = customerTab.value;
    return Scaffold(
      body: IndexedStack(index: i, children: [
        const CustomerHome(),
        if (i == 1) const OrdersTab() else const SizedBox.shrink(),
        if (i == 2) PricesTab(onOrder: () => customerTab.value = 0) else const SizedBox.shrink(),
        if (i == 3) const MessagesTab() else const SizedBox.shrink(),
      ]),
      bottomNavigationBar: CustomerNavBar(index: i, onTap: (v) async {
        if ((v == 1 || v == 3) && !await needLogin(context)) return;   // «طلباتي» تحتاج حساباً؛ الباقي مفتوح للزائر
        customerTab.value = v;
      }),
    );
  }
}

const _labels = {
  'open': 'قيد البحث', 'searching': 'قيد البحث', 'assigned': 'تم قبول طلبك', 'enroute': 'الفني في الطريق', 'arrived': 'وصل الفني', 'inspecting': 'يعاين',
  'quoted': 'بانتظار موافقتك', 'working': 'قيد التنفيذ', 'awaiting_payment': 'بانتظار الدفع', 'done': 'مكتمل', 'cancelled': 'ملغي',
};

const _months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/// وقت نسبي مقروء: «اليوم 6:36 م» • «أمس 11:46 ص» • «7 نوفمبر».
String relWhen(int ms, [DateTime? nowAt]) {
  final d = DateTime.fromMillisecondsSinceEpoch(ms), n = nowAt ?? DateTime.now();
  final day = DateTime(d.year, d.month, d.day), today = DateTime(n.year, n.month, n.day);
  final h12 = d.hour % 12 == 0 ? 12 : d.hour % 12;
  final t = '$h12:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'ص' : 'م'}';
  final diff = today.difference(day).inDays;
  if (diff == 0) return 'اليوم $t';
  if (diff == 1) return 'أمس $t';
  return '${d.day} ${_months[d.month - 1]}${d.year != n.year ? ' ${d.year}' : ''}';
}

/// طلباتي: النشطة أولاً ثم السجل، بشارات حالة هادئة وهيكل تحميل
class OrdersTab extends StatefulWidget {
  const OrdersTab({super.key});

  @override
  State<OrdersTab> createState() => _OrdersTabState();
}

class _OrdersTabState extends State<OrdersTab> {
  List<Map<String, dynamic>>? items;
  String? err;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/requests');
      if (mounted) setState(() { items = (j['items'] as List).cast<Map<String, dynamic>>(); err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Color _tone(String st) => st == 'done' ? const Color(0xFFD7F0DD) : st == 'cancelled' ? const Color(0xFFEDEDED) : const Color(0xFFFFF0C2);

  Widget _skeleton() => Column(children: [for (var i = 0; i < 3; i++) Container(key: Key('orders_skeleton_$i'), height: 78, margin: const EdgeInsets.only(bottom: 10), decoration: BoxDecoration(color: const Color(0xFFE9ECF4), borderRadius: BorderRadius.circular(16)))]);

  bool _isActive(Map<String, dynamic> r) => r['status'] != 'done' && r['status'] != 'cancelled';

  Widget _head(String t) => Padding(padding: const EdgeInsets.fromLTRB(4, 8, 4, 8), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: Color(0xFF454E66))));

  Widget _card(Map<String, dynamic> r) =>
Card(
              elevation: 1.5,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: ListTile(
                key: Key('order_${r['id']}'),
                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                leading: SvcIcon(craftEmoji[r['craft']], size: 28),
                title: Text(r['status'] == 'cancelled' ? 'طلب ${craftName(r['craft'])} ملغي' : craftName(r['craft']), style: const TextStyle(fontWeight: FontWeight.w800)),
                subtitle: Text([if (r['workerName'] != null) '${r['workerName']}' else if ((r['offers'] ?? 0) is num && (r['offers'] ?? 0) > 0) (r['offers'] == 1 ? 'وصلك عرض' : r['offers'] == 2 ? 'وصلك عرضان' : 'وصلك ${r['offers']} عروض') else if (r['status'] != 'cancelled' && r['status'] != 'done') 'بانتظار فني', relWhen((r['createdAt'] as num).toInt()), if (r['price'] != null) '${money(r['price'])} ريال', if (r['warranty'] == true) 'عليه ضمان'].join(' · '), style: const TextStyle(fontSize: 13)),
                trailing: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: _tone(r['status'].toString()), borderRadius: BorderRadius.circular(20)), child: Text(r['status'] == 'open' && ((r['offers'] ?? 0) as num) > 0 ? 'وصلت العروض' : _labels[r['status']] ?? '', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700))),
                onTap: () async {
                  await Navigator.push(context, MaterialPageRoute(builder: (_) => RequestScreen(requestId: r['id'].toString())));
                  load();
                },
              ),
            );

  Future<void> _problem(Map<String, dynamic> r) async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('عندي مشكلة'),
        content: TextField(key: const Key('order_problem_text'), controller: c, maxLines: 3, decoration: InputDecoration(hintText: tr('ماذا عاد من العطل؟'))),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('order_problem_send'), onPressed: () => Navigator.pop(ctx, true), child: const Text('أرسل'))],
      ),
    );
    if (ok != true || c.text.trim().isEmpty) return;
    try {
      await Api.post('/api/requests/${r['id']}/warranty', {'text': c.text.trim()});
      if (!mounted) return;
      await openCase(context, '${r['id']}');
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
    if (mounted) load();
  }

  Widget _withProblem(Map<String, dynamic> r) => r['warranty'] != true || r['status'] != 'done'
      ? _card(r)
      : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _card(r),
          OutlinedButton.icon(key: Key('problem_${r['id']}'), onPressed: () => _problem(r), icon: const Icon(Icons.flag_outlined), label: const Text('عندي مشكلة')),
          const SizedBox(height: 8),
        ]);

  @override
  Widget build(BuildContext context) {
    final list = items;
    return Scaffold(
      appBar: AppBar(title: const Text('طلباتي'), leading: const ProfileButton(), actions: [const NoticesButton(), IconButton(onPressed: load, icon: const Icon(Icons.refresh)), const AppMenuButton()]),
      body: RefreshIndicator(
        onRefresh: load,
        child: ListView(padding: const EdgeInsets.all(14), children: [
          if (list == null && err == null) _skeleton(),
          if (err != null) Padding(padding: const EdgeInsets.all(20), child: Center(child: Text(err!))),
          if (list != null && list.isEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 60, 20, 20),
              child: Column(children: [
                const Text('🧰', style: TextStyle(fontSize: 56)),
                const SizedBox(height: 10),
                const Text('لا طلبات بعد', key: Key('orders_empty'), style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                Text('حين تطلب فنياً ستجد طلبك وحالته هنا.', textAlign: TextAlign.center, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
                const SizedBox(height: 16),
                FilledButton.icon(key: const Key('orders_empty_cta'), onPressed: () => customerTab.value = 0, icon: const Icon(Icons.add), label: const Text('اطلب فنياً')),
              ]),
            ),
          if (list != null && list.any(_isActive)) _head('طلباتي الحالية'),
          for (final r in (list ?? const <Map<String, dynamic>>[]).where(_isActive)) _card(r),
          if (list != null && list.any((r) => !_isActive(r))) _head('السابقة'),
          for (final r in (list ?? const <Map<String, dynamic>>[]).where((r) => !_isActive(r))) _withProblem(r),
        ]),
      ),
    );
  }
}
