import 'package:flutter/material.dart';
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
import 'login.dart' show needLogin;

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
      ]),
      bottomNavigationBar: CustomerNavBar(index: i, onTap: (v) async {
        if (v == 1 && !await needLogin(context)) return;   // «طلباتي» تحتاج حساباً؛ الباقي مفتوح للزائر
        customerTab.value = v;
      }),
    );
  }
}

const _labels = {
  'open': 'قيد البحث', 'searching': 'قيد البحث', 'assigned': 'تم قبول طلبك', 'enroute': 'الفني في الطريق', 'arrived': 'وصل الفني', 'inspecting': 'يعاين',
  'quoted': 'بانتظار موافقتك', 'working': 'قيد التنفيذ', 'awaiting_payment': 'بانتظار الدفع', 'done': 'مكتمل', 'cancelled': 'ملغي',
};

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

  @override
  Widget build(BuildContext context) {
    final list = items;
    return Scaffold(
      appBar: AppBar(title: const Text('طلباتي'), leading: const ProfileButton(), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh)), const AppMenuButton()]),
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
          for (final r in list ?? const <Map<String, dynamic>>[])
            Card(
              elevation: 1.5,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: ListTile(
                key: Key('order_${r['id']}'),
                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                leading: Text(craftEmoji[r['craft']] ?? '🛠️', style: const TextStyle(fontSize: 28)),
                title: Text(r['workerName'] != null ? '${r['workerName']}' : r['status'] == 'cancelled' ? 'طلب ${craftName(r['craft'])} ملغي' : 'بانتظار فني', style: const TextStyle(fontWeight: FontWeight.w800)),
                subtitle: Text('${DateTime.fromMillisecondsSinceEpoch((r['createdAt'] as num).toInt()).toString().substring(0, 16)}${r['price'] != null ? ' · ${money(r['price'])} ريال' : ''}${r['warranty'] == true ? ' · عليه ضمان' : ''}', style: const TextStyle(fontSize: 12)),
                trailing: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: _tone(r['status'].toString()), borderRadius: BorderRadius.circular(20)), child: Text(_labels[r['status']] ?? '', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700))),
                onTap: () async {
                  await Navigator.push(context, MaterialPageRoute(builder: (_) => RequestScreen(requestId: r['id'].toString())));
                  load();
                },
              ),
            ),
        ]),
      ),
    );
  }
}
