import 'package:flutter/material.dart';
import '../api.dart';

/// المالية: ما على الفنيين، وما حُوِّل بانتظار تأكيدك، وحصص المنصة والمشرفين
class FinanceAdminScreen extends StatefulWidget {
  const FinanceAdminScreen({super.key});

  @override
  State<FinanceAdminScreen> createState() => _FinanceAdminScreenState();
}

class _FinanceAdminScreenState extends State<FinanceAdminScreen> {
  Map<String, dynamic>? r;
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/finance');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { r = j; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/finance');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(String id, String a) async {
    setState(() => busy = true);
    try {
      await Api.post('/api/admin/payments/$id/$a', {});
      await load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget _kv(String k, Object? v) => Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(children: [Expanded(child: Text(k)), Text('$v ريال', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))]));

  @override
  Widget build(BuildContext context) {
    final x = r;
    return Scaffold(
      appBar: AppBar(title: const Text('المالية'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))]),
      body: x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(12), children: [
                Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(children: [
                  _kv('مستحق على الفنيين', x['dueFromWorkers']),
                  _kv('محصَّل من الفنيين', x['collectedFromWorkers']),
                  _kv('حصة المنصة', x['platformShare']),
                  _kv('حصص المشرفين المتراكمة', x['sponsorAccrued']),
                  _kv('حصص المشرفين المجمّدة', x['sponsorHeld']),
                ]))),
                const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('حوالات بانتظار تأكيدك', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                if ((x['pendingPayments'] as List).isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا حوالات معلّقة', style: TextStyle(color: Colors.black54))),
                for (final p in (x['pendingPayments'] as List).cast<Map<String, dynamic>>())
                  Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${p['worker']} · ${p['amount']} ريال', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('المرجع: ${p['ref']}', style: const TextStyle(color: Colors.black54)),
                    Wrap(spacing: 8, children: [
                      FilledButton(key: Key('pay_ok_${p['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(90, 40)), onPressed: busy ? null : () => _act(p['id'].toString(), 'confirm'), child: const Text('أكّد الاستلام')),
                      OutlinedButton(key: Key('pay_no_${p['id']}'), onPressed: busy ? null : () => _act(p['id'].toString(), 'reject'), child: const Text('لم يصل')),
                    ]),
                  ]))),
                const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('الفنيون المدينون', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                if ((x['debtors'] as List).isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا مستحقات', style: TextStyle(color: Colors.black54))),
                for (final d in (x['debtors'] as List).cast<Map<String, dynamic>>())
                  Card(child: ListTile(title: Text('${d['name']}', style: const TextStyle(fontWeight: FontWeight.w800)), subtitle: Text('${d['count']} طلب'), trailing: Text('${d['due']} ريال', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)))),
              ]),
            ),
    );
  }
}
