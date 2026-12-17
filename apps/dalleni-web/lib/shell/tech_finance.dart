import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../ui/services.dart' show money;
import '../ui/worker_home.dart' show workerEarningsRoute;
import 'ds.dart';

/// «المالية» للفني بشكل البروتوتايب: فاتورة الشهر، كشف الحساب، وتوزيع العمولة. الأرقام من كشف الخادم.
class ShellTechFinance extends StatefulWidget {
  const ShellTechFinance({super.key});
  @override
  State<ShellTechFinance> createState() => _ShellTechFinanceState();
}

class _ShellTechFinanceState extends State<ShellTechFinance> {
  Map<String, dynamic>? _s;
  String? _err;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/worker/statement');
      if (mounted) setState(() { _s = j; _err = null; });
    } catch (_) {
      if (mounted) setState(() => _err = 'تعذّر تحميل كشف الحساب');
    }
  }

  num _n(Object? v) => v is num ? v : 0;

  @override
  Widget build(BuildContext context) {
    final s = _s;
    if (s == null) return Center(key: const Key('fin_wait'), child: _err == null ? const CircularProgressIndicator() : Text(_err!));
    final items = ((s['items'] ?? []) as List).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
    final inv = ((s['invoices'] ?? []) as List).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
    final cur = inv.isEmpty ? null : inv.last;
    final tt = (s['totals'] ?? {}) as Map;
    final dueDay = s['dueDay'] ?? 5;
    final platform = items.fold<num>(0, (a, x) => a + _n(x['platform']));
    final sponsor = items.fold<num>(0, (a, x) => a + _n(x['sponsor']));
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(key: const Key('tech_finance'), padding: const EdgeInsets.only(bottom: 24), children: [
        const ShSection('المالية · فاتورتي الشهرية'),
        ShCard(
          key: const Key('fin_invoice'),
          child: Column(children: [
            Text(cur == null ? 'لا فاتورة بعد' : '${cur['label']}', style: const TextStyle(fontSize: 12, color: Ds.mut)),
            const SizedBox(height: 6),
            Text('${money(_n(tt['due']))} ريال', style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900)),
            const SizedBox(height: 6),
            Text('${cur == null ? 0 : cur['orders']} طلباً · تصدر الفاتورة أول الشهر وتُسدَّد مرة واحدة قبل نهاية يوم $dueDay', textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, color: Ds.mut)),
            if (_n(tt['due']) > 0) Padding(
              padding: const EdgeInsets.only(top: 10),
              child: FilledButton(
                key: const Key('fin_pay'),
                style: FilledButton.styleFrom(backgroundColor: Ds.wa, foregroundColor: Colors.white, minimumSize: const Size(0, 46)),
                onPressed: () => Navigator.of(context).push(workerEarningsRoute()),
                child: const Text('سدّدت'),
              ),
            ),
          ]),
        ),
        ShCard(
          key: const Key('fin_statement'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('كشف الحساب', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            if (items.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text('لا طلبات مكتملة بعد', style: TextStyle(color: Ds.mut))),
            for (final x in items) ...[
              _line('${craftName(x['craft'])} · ${money(_n(x['collected']))} ريال', '+${money(_n(x['collected']))}', Ds.ok),
              _line(x['dispute'] != null ? 'عمولة الطلب (اعتراض)' : 'عمولة الطلب', '−${money(_n(x['due']))}', Ds.bad),
            ],
            const Divider(height: 18),
            _line('رصيدك المتبقي', '${money(_n(tt['earned']))} ريال', Ds.ink, bold: true),
          ]),
        ),
        if (items.isNotEmpty) ShCard(
          key: const Key('fin_split'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('توزيعها', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            _line('المنصة', money(platform), Ds.ink),
            _line('المحل', money(sponsor), Ds.ink),
          ]),
        ),
      ]),
    );
  }

  Widget _line(String a, String b, Color c, {bool bold = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 7),
        child: Row(children: [
          Expanded(child: Text(a, style: TextStyle(fontSize: 14, fontWeight: bold ? FontWeight.w800 : FontWeight.w400))),
          Text(b, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: c)),
        ]),
      );
}
